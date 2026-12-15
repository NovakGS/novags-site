<#
  Read PW Photo Positions.ps1  (Novak Geospatial Solutions, Dec 15 2026)
  READ ONLY: reads where each Peaceful Waters (26-244) gallery photo was taken and which way the camera faced,
  from the DJI data saved inside each photo (GPS, altitude, gimbal yaw/pitch), and looks for video flight data
  (.SRT files next to DJI videos, DJI flight logs). Changes nothing in the job folder.
  Writes %TEMP%\pw-positions\positions.json and a short summary to paste back.
  With -Upload it also puts positions.json beside the gallery (R2 _listings/UCHP/peaceful-waters/gallery/positions.json),
  which only the preview reads for now.
  Run:  powershell -ExecutionPolicy Bypass -File "C:\NovakGS_Work\99_Tools\Read PW Photo Positions.ps1" [-Upload]
#>
param(
  [string]$JobFolder = 'C:\NovakGS_Work\01_Active\26-244_UCMLP_Peaceful-Waters-LLC',
  [string]$MediaFolder = 'C:\NovakGS_Work\01_Active\26-244_UCMLP_Peaceful-Waters-LLC\02_Processing\Final Media\Aerial Photos',
  [string]$KeyFile = 'C:\NovakGS_Work\99_Tools\_secrets\r2_upload_key.ini',
  [string]$Prefix = '_listings/UCHP/peaceful-waters/gallery/',
  [switch]$Upload
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Net.Http

# ---------------------------------------------------------------- R2 key + signing (same as Make 3D Client Page.ps1)
function Read-UploadKey {
  if (-not (Test-Path -LiteralPath $KeyFile)) { throw "Can't find the R2 upload key at $KeyFile." }
  $kv = @{}
  foreach ($line in (Get-Content -LiteralPath $KeyFile -Encoding UTF8)) {
    $t = $line.Trim()
    if (-not $t -or $t.StartsWith('#') -or $t.StartsWith(';') -or $t.StartsWith('[')) { continue }
    $m = [regex]::Match($t, '^([^=:]+?)\s*[=:]\s*(.*)$'); if (-not $m.Success) { continue }
    $kv[($m.Groups[1].Value.Trim().ToLower() -replace '[\s\-\.]', '_')] = $m.Groups[2].Value.Trim().Trim('"').Trim("'")
  }
  function Pick($names) { foreach ($n in $names) { foreach ($k in $kv.Keys) { if ($k -eq $n -or $k.EndsWith('_' + $n)) { if ($kv[$k]) { return $kv[$k] } } } }; return $null }
  $key = [ordered]@{
    AccessKey = (Pick @('access_key_id', 'aws_access_key_id', 'accesskeyid', 'access_key', 'key_id'))
    Secret    = (Pick @('secret_access_key', 'aws_secret_access_key', 'secretaccesskey', 'secret_key', 'secret'))
    Account   = (Pick @('account_id', 'accountid', 'account')); Endpoint = $null
    Bucket    = (Pick @('bucket_name', 'bucket'))
  }
  foreach ($k in $kv.Keys) { if ($kv[$k] -match 'r2\.cloudflarestorage\.com') { $key.Endpoint = $kv[$k]; break } }
  if (-not $key.Endpoint -and $key.Account) { $key.Endpoint = "https://$($key.Account).r2.cloudflarestorage.com" }
  if ($key.Endpoint) {
    $key.Endpoint = $key.Endpoint.TrimEnd('/'); if ($key.Endpoint -notmatch '^https://') { $key.Endpoint = 'https://' + $key.Endpoint }
    $u = [Uri]$key.Endpoint
    if ($u.AbsolutePath.Trim('/')) { if (-not $key.Bucket) { $key.Bucket = $u.AbsolutePath.Trim('/') }; $key.Endpoint = $u.GetLeftPart([UriPartial]::Authority) }
  }
  if (-not $key.Bucket) { $key.Bucket = 'novak-client-data' }
  if (-not $key.AccessKey -or -not $key.Secret -or -not $key.Endpoint) { throw "The upload key file is missing the access key, secret or account id." }
  return [pscustomobject]$key
}
function Get-Sha256Hex([byte[]]$b) { $h = [Security.Cryptography.SHA256]::Create(); try { return (-join ($h.ComputeHash($b) | ForEach-Object { $_.ToString('x2') })) } finally { $h.Dispose() } }
function Get-Hmac([byte[]]$key, [string]$data) { $h = New-Object Security.Cryptography.HMACSHA256 (, $key); try { return $h.ComputeHash([Text.Encoding]::UTF8.GetBytes($data)) } finally { $h.Dispose() } }
function ConvertTo-UriPart([string]$s, [bool]$keepSlash) {
  $sb = New-Object Text.StringBuilder
  foreach ($b in [Text.Encoding]::UTF8.GetBytes($s)) {
    $c = [char]$b
    if (($b -ge 65 -and $b -le 90) -or ($b -ge 97 -and $b -le 122) -or ($b -ge 48 -and $b -le 57) -or $c -eq '-' -or $c -eq '_' -or $c -eq '.' -or $c -eq '~' -or ($keepSlash -and $c -eq '/')) { [void]$sb.Append($c) }
    else { [void]$sb.Append('%' + $b.ToString('X2')) }
  }
  return $sb.ToString()
}
function New-SignedRequest($key, [string]$method, [string]$objectKey, [string]$payloadHash, [hashtable]$extra) {
  $host_ = ([Uri]$key.Endpoint).Host
  $path = '/' + (ConvertTo-UriPart $key.Bucket $false) + '/' + (ConvertTo-UriPart $objectKey $true)
  $now = [DateTime]::UtcNow; $amzDate = $now.ToString('yyyyMMddTHHmmssZ'); $day = $now.ToString('yyyyMMdd')
  $h = @{ 'host' = $host_; 'x-amz-content-sha256' = $payloadHash; 'x-amz-date' = $amzDate }
  if ($extra) { foreach ($k in $extra.Keys) { $h[$k.ToLower()] = [string]$extra[$k] } }
  $names = @($h.Keys | Sort-Object)
  $canonHeaders = (-join ($names | ForEach-Object { $_ + ':' + ($h[$_].Trim() -replace '\s+', ' ') + "`n" }))
  $signed = $names -join ';'
  $canon = $method + "`n" + $path + "`n`n" + $canonHeaders + "`n" + $signed + "`n" + $payloadHash
  $scope = "$day/auto/s3/aws4_request"
  $toSign = "AWS4-HMAC-SHA256`n$amzDate`n$scope`n" + (Get-Sha256Hex ([Text.Encoding]::UTF8.GetBytes($canon)))
  $k1 = Get-Hmac ([Text.Encoding]::UTF8.GetBytes('AWS4' + $key.Secret)) $day
  $k2 = Get-Hmac $k1 'auto'; $k3 = Get-Hmac $k2 's3'; $k4 = Get-Hmac $k3 'aws4_request'
  $sig = -join ((Get-Hmac $k4 $toSign) | ForEach-Object { $_.ToString('x2') })
  $h['authorization'] = "AWS4-HMAC-SHA256 Credential=$($key.AccessKey)/$scope, SignedHeaders=$signed, Signature=$sig"
  return [pscustomobject]@{ Url = $key.Endpoint + $path; Headers = $h }
}
function Send-Small([string]$objectKey, [byte[]]$bytes, [string]$type) {
  $s = New-SignedRequest $script:Key 'PUT' $objectKey (Get-Sha256Hex $bytes) @{ 'content-type' = $type }
  $http = New-Object System.Net.Http.HttpClient
  $msg = New-Object System.Net.Http.HttpRequestMessage ([System.Net.Http.HttpMethod]::Put, $s.Url)
  $msg.Content = New-Object System.Net.Http.ByteArrayContent (, $bytes)
  foreach ($k in $s.Headers.Keys) { if ($k -eq 'host') { continue }; if ($k -eq 'content-type') { [void]$msg.Content.Headers.TryAddWithoutValidation($k, $s.Headers[$k]) } else { [void]$msg.Headers.TryAddWithoutValidation($k, $s.Headers[$k]) } }
  $r = $http.SendAsync($msg).GetAwaiter().GetResult()
  if (-not $r.IsSuccessStatusCode) { throw ("Upload failed: HTTP {0}" -f [int]$r.StatusCode) }
}

# ---------------------------------------------------------------- reading the DJI data in a photo
function Get-Xmp([string]$file) {
  # DJI keeps its drone-dji:... values in the XMP text near the start of a JPG; a TIF may keep it anywhere.
  $len = (Get-Item -LiteralPath $file).Length
  $n = [int][Math]::Min($len, $(if ($file -match '\.tiff?$') { 200MB } else { 2MB }))
  $fs = [IO.File]::OpenRead($file); try { $buf = New-Object byte[] $n; [void]$fs.Read($buf, 0, $n) } finally { $fs.Dispose() }
  $txt = [Text.Encoding]::GetEncoding(28591).GetString($buf)
  $i = $txt.IndexOf('<x:xmpmeta'); if ($i -lt 0) { return $null }
  $j = $txt.IndexOf('</x:xmpmeta>', $i); if ($j -lt 0) { $j = [Math]::Min($txt.Length, $i + 200000) }
  return $txt.Substring($i, $j - $i)
}
function Get-XmpNum([string]$xmp, [string[]]$names) {
  foreach ($nm in $names) {
    $m = [regex]::Match($xmp, '(?:drone-dji|drone|crs|exif|tiff):' + $nm + '\s*=\s*"([^"]+)"', 'IgnoreCase')
    if (-not $m.Success) { $m = [regex]::Match($xmp, '<(?:drone-dji|drone):' + $nm + '>([^<]+)<', 'IgnoreCase') }
    if ($m.Success) { $v = 0.0; if ([double]::TryParse($m.Groups[1].Value.Trim(), [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$v)) { return $v } }
  }
  return $null
}
function Get-ExifGps([string]$file) {
  try { $img = [Drawing.Image]::FromFile($file) } catch { return $null }
  try {
    $ids = $img.PropertyIdList
    if (-not (($ids -contains 2) -and ($ids -contains 4))) { return $null }
    function R3($p) { $v = $p.Value; $d = 0.0; for ($k = 0; $k -lt 3; $k++) { $a = [BitConverter]::ToUInt32($v, $k * 8); $b = [BitConverter]::ToUInt32($v, $k * 8 + 4); if ($b) { $d += ($a / $b) / [Math]::Pow(60, $k) } }; return $d }
    $lat = R3 $img.GetPropertyItem(2); $lon = R3 $img.GetPropertyItem(4)
    if ($ids -contains 1 -and [char]$img.GetPropertyItem(1).Value[0] -eq 'S') { $lat = -$lat }
    if ($ids -contains 3 -and [char]$img.GetPropertyItem(3).Value[0] -eq 'W') { $lon = -$lon }
    $alt = $null; if ($ids -contains 6) { $v = $img.GetPropertyItem(6).Value; $b = [BitConverter]::ToUInt32($v, 4); if ($b) { $alt = [BitConverter]::ToUInt32($v, 0) / $b } }
    return @{ lat = $lat; lon = $lon; alt = $alt }
  } finally { $img.Dispose() }
}
function Read-Photo([string]$file) {
  $r = [ordered]@{ lat = $null; lon = $null; altAbs = $null; altRel = $null; yaw = $null; pitch = $null; flightYaw = $null; src = $null }
  $x = Get-Xmp $file
  if ($x) {
    $r.lat = Get-XmpNum $x @('GpsLatitude'); $r.lon = Get-XmpNum $x @('GpsLongitude', 'GpsLongtitude')
    $r.altAbs = Get-XmpNum $x @('AbsoluteAltitude'); $r.altRel = Get-XmpNum $x @('RelativeAltitude')
    $r.yaw = Get-XmpNum $x @('GimbalYawDegree'); $r.pitch = Get-XmpNum $x @('GimbalPitchDegree'); $r.flightYaw = Get-XmpNum $x @('FlightYawDegree')
    if ($r.lat -ne $null) { $r.src = 'xmp' }
  }
  if ($r.lat -eq $null) { $g = Get-ExifGps $file; if ($g) { $r.lat = $g.lat; $r.lon = $g.lon; if ($r.altAbs -eq $null) { $r.altAbs = $g.alt }; $r.src = 'exif' } }
  return $r
}
function Num([string]$name) { $m = [regex]::Match($name, '(\d+)(?!.*\d)'); if ($m.Success) { return [int]$m.Groups[1].Value }; return $null }

# ---------------------------------------------------------------- photos
$clean = @(Get-ChildItem -LiteralPath (Join-Path $MediaFolder 'Clean') -File | Where-Object { $_.Extension -match '^\.jpe?g$' } | Sort-Object Name)
$parc = @(Get-ChildItem -LiteralPath (Join-Path $MediaFolder 'Parceled') -File | Where-Object { $_.Extension -match '^\.tiff?$' } | Sort-Object Name)
$photos = @(); $missing = @(); $byNum = @{}
foreach ($f in $clean) {
  $p = Read-Photo $f.FullName
  $o = [ordered]@{ f = "clean/$($f.Name)"; source = $f.Name }; foreach ($k in $p.Keys) { $o[$k] = $p[$k] }
  $photos += $o; $n = Num ([IO.Path]::GetFileNameWithoutExtension($f.Name)); if ($n -ne $null -and $p.lat -ne $null) { $byNum[$n] = $o }
  if ($p.lat -eq $null) { $missing += "clean\$($f.Name): no GPS" } elseif ($p.yaw -eq $null) { $missing += "clean\$($f.Name): GPS but no camera heading" }
}
foreach ($f in $parc) {
  $p = Read-Photo $f.FullName
  $o = [ordered]@{ f = "parceled/$([IO.Path]::GetFileNameWithoutExtension($f.Name)).jpg"; source = $f.Name }; foreach ($k in $p.Keys) { $o[$k] = $p[$k] }
  if ($p.lat -eq $null) {
    $n = Num (([IO.Path]::GetFileNameWithoutExtension($f.Name)) -replace '(?i)_?parcel(ed)?', '')
    if ($n -ne $null -and $byNum.ContainsKey($n)) {
      $c = $byNum[$n]; foreach ($k in 'lat', 'lon', 'altAbs', 'altRel', 'yaw', 'pitch', 'flightYaw') { $o[$k] = $c[$k] }; $o['src'] = 'same number as ' + $c.source
    } else { $missing += "parceled\$($f.Name): no GPS and no clean photo with the same number" }
  } elseif ($p.yaw -eq $null) { $missing += "parceled\$($f.Name): GPS but no camera heading" }
  $photos += $o
}

# ---------------------------------------------------------------- video flight data (look only)
$vids = @(Get-ChildItem -LiteralPath $JobFolder -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -match '^\.(mp4|mov)$' })
$srts = @(Get-ChildItem -LiteralPath $JobFolder -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -match '^\.srt$' })
$logs = @(Get-ChildItem -LiteralPath $JobFolder -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)^DJIFlightRecord|FlightRecord.*\.txt$|\.(csv|kml|kmz)$' -and $_.FullName -match '(?i)flight|log|record|track' })
$tracks = @()
foreach ($s in $srts) {
  $pts = New-Object System.Collections.ArrayList
  foreach ($line in [IO.File]::ReadLines($s.FullName)) {
    $la = [regex]::Match($line, '\[latitude\s*:\s*(-?\d+\.\d+)\]'); $lo = [regex]::Match($line, '\[long(?:t)?itude\s*:\s*(-?\d+\.\d+)\]')
    if (-not $la.Success) { $la = [regex]::Match($line, 'GPS\s*\(\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)'); if ($la.Success) { [void]$pts.Add(@([double]$la.Groups[2].Value, [double]$la.Groups[1].Value)) }; continue }
    if ($lo.Success) { [void]$pts.Add(@([double]$lo.Groups[1].Value, [double]$la.Groups[1].Value)) }
  }
  $thin = @(); for ($k = 0; $k -lt $pts.Count; $k += [Math]::Max(1, [int]($pts.Count / 400))) { $thin += , $pts[$k] }
  $tracks += [ordered]@{ video = $s.BaseName; srt = $s.FullName.Substring($JobFolder.Length + 1); points = $pts.Count; path = $thin }
}

$out = [ordered]@{ made = (Get-Date).ToString('s'); photos = $photos; tracks = $tracks }
$work = Join-Path $env:TEMP 'pw-positions'; New-Item -ItemType Directory -Path $work -Force | Out-Null
$jsonFile = Join-Path $work 'positions.json'
[IO.File]::WriteAllText($jsonFile, ($out | ConvertTo-Json -Depth 8 -Compress), (New-Object Text.UTF8Encoding $false))

# ---------------------------------------------------------------- summary to paste back
$inv = [Globalization.CultureInfo]::InvariantCulture
Write-Host ''; Write-Host '=== PW photo positions ===' -ForegroundColor Cyan
foreach ($p in $photos) {
  $ll = if ($p.lat -ne $null) { [string]::Format($inv, '{0:0.000000},{1:0.000000}', $p.lat, $p.lon) } else { 'no GPS' }
  Write-Host ([string]::Format($inv, '{0} | {1} | rel alt {2} | yaw {3} | pitch {4} | from {5}', $p.f, $ll, $p.altRel, $p.yaw, $p.pitch, $p.src))
}
Write-Host ("Photos: {0}, with GPS: {1}, with heading: {2}" -f $photos.Count, @($photos | Where-Object { $_.lat -ne $null }).Count, @($photos | Where-Object { $_.yaw -ne $null }).Count)
if ($missing.Count) { Write-Host 'Missing:' -ForegroundColor Yellow; $missing | ForEach-Object { Write-Host "  $_" } }
Write-Host ("Videos in job folder: {0}; .SRT files: {1}; flight-log-like files: {2}" -f $vids.Count, $srts.Count, $logs.Count)
$vids | Select-Object -First 30 | ForEach-Object { Write-Host ("  video: {0} ({1:N0} MB)" -f $_.FullName.Substring($JobFolder.Length + 1), ($_.Length / 1MB)) }
$tracks | ForEach-Object { Write-Host ("  track: {0}, {1} points" -f $_.srt, $_.points) }
$logs | Select-Object -First 20 | ForEach-Object { Write-Host ("  log: {0}" -f $_.FullName.Substring($JobFolder.Length + 1)) }
Write-Host "Saved: $jsonFile"
if ($Upload) { $script:Key = Read-UploadKey; Send-Small ($Prefix + 'positions.json') ([IO.File]::ReadAllBytes($jsonFile)) 'application/json'; Write-Host 'Uploaded positions.json beside the gallery.' -ForegroundColor Green }
