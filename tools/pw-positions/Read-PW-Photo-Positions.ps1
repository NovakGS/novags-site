<#
  Read PW Photo Positions.ps1  (Novak Geospatial Solutions, Dec 15 2026)
  READ ONLY: reads where each Peaceful Waters (26-244) gallery photo was taken and which way the camera faced,
  from the DJI data saved inside each photo (GPS, altitude, gimbal yaw/pitch) and from the flight data DJI records
  inside each original video (per-frame position, height and camera direction, read with ffmpeg; .SRT files too).
  Each still is matched to the video frame taken at the same spot to get its camera direction.
  Changes nothing: videos and photos are only read.
  Writes %TEMP%\pw-positions\positions.json and a short summary to paste back.
  With -Upload it also puts positions.json beside the gallery (R2 _listings/UCHP/peaceful-waters/gallery/positions.json),
  which only the preview reads for now.
  Run:  powershell -ExecutionPolicy Bypass -File "C:\NovakGS_Work\99_Tools\Read PW Photo Positions.ps1" [-Upload]
#>
param(
  [string]$JobFolder = 'C:\NovakGS_Work\01_Active\26-244_UCMLP_Peaceful-Waters-LLC',
  [string]$MediaFolder = 'C:\NovakGS_Work\01_Active\26-244_UCMLP_Peaceful-Waters-LLC\02_Processing\Final Media\Aerial Photos',
  [string]$KeyFile = 'C:\NovakGS_Work\99_Tools\_secrets\r2_upload_key.ini',
  [string]$VideoFolder = 'C:\Users\Novak\Desktop\26-244 Aerials',
  [string]$FfmpegPath = '',
  [string]$Prefix = '_listings/UCHP/peaceful-waters/gallery/',
  [double]$MatchMeters = 2.0,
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
function Get-ExifTime([string]$file) {
  try { $img = [Drawing.Image]::FromFile($file) } catch { return $null }
  try {
    if (-not ($img.PropertyIdList -contains 36867)) { return $null }
    $txt = [Text.Encoding]::ASCII.GetString($img.GetPropertyItem(36867).Value).Trim([char]0, ' ')
    $d = [DateTime]::MinValue
    if ([DateTime]::TryParseExact($txt, 'yyyy:MM:dd HH:mm:ss', [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$d)) { return $d }
    return $null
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
  $tm = Get-ExifTime $file; $r['taken'] = $(if ($tm) { $tm.ToString('s') } else { $null })
  return $r
}
function Num([string]$name) { $m = [regex]::Match($name, '(\d+)(?!.*\d)'); if ($m.Success) { return [int]$m.Groups[1].Value }; return $null }

# ---------------------------------------------------------------- photos
$clean = @(Get-ChildItem -LiteralPath (Join-Path $MediaFolder 'Clean') -File | Where-Object { $_.Extension -match '^\.jpe?g$' } | Sort-Object Name)
$parc = @(Get-ChildItem -LiteralPath (Join-Path $MediaFolder 'Parceled') -File | Where-Object { $_.Extension -match '^\.tiff?$' } | Sort-Object Name)
$photos = @(); $missing = @(); $byNum = @{}; $borrow = @()
foreach ($f in $clean) {
  $p = Read-Photo $f.FullName
  $o = [ordered]@{ f = "clean/$($f.Name)"; source = $f.Name }; foreach ($k in $p.Keys) { $o[$k] = $p[$k] }
  $photos += $o; $n = Num ([IO.Path]::GetFileNameWithoutExtension($f.Name)); if ($n -ne $null -and $p.lat -ne $null) { $byNum[$n] = $o }
  if ($p.lat -eq $null) { $missing += "clean\$($f.Name): no GPS" }
}
foreach ($f in $parc) {
  $p = Read-Photo $f.FullName
  $o = [ordered]@{ f = "parceled/$([IO.Path]::GetFileNameWithoutExtension($f.Name)).jpg"; source = $f.Name }; foreach ($k in $p.Keys) { $o[$k] = $p[$k] }
  if ($p.lat -eq $null) {
    $n = Num (([IO.Path]::GetFileNameWithoutExtension($f.Name)) -replace '(?i)_?parcel(ed)?', '')
    if ($n -ne $null -and $byNum.ContainsKey($n)) { $borrow += , @($o, $byNum[$n]) }
    else { $missing += "parceled\$($f.Name): no GPS and no clean photo with the same number" }
  }
  $photos += $o
}

# ---------------------------------------------------------------- video flight data (read only)
function ToD([string]$s) { $v = 0.0; if ([double]::TryParse($s, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$v)) { return $v }; return $null }
function Find-Field([string]$b, [string]$pat) { $m = [regex]::Match($b, $pat, 'IgnoreCase'); if ($m.Success) { return (ToD $m.Groups[1].Value) }; return $null }
function Read-DjiTelemetry([string]$text) {
  # One subtitle block per video frame: FrameCnt, a date/time line, [latitude: ..] [longitude: ..] [rel_alt: .. abs_alt: ..] [gb_yaw: .. gb_pitch: ..]
  $pts = New-Object System.Collections.ArrayList
  $num = '(-?\d+(?:\.\d+)?)'
  foreach ($b in [regex]::Split($text, '\r?\n\s*\r?\n')) {
    $lat = Find-Field $b ('\blatitude\s*[:=]\s*' + $num); $lon = Find-Field $b ('\blong(?:t)?itude\s*[:=]\s*' + $num)
    if ($lat -eq $null -or $lon -eq $null) {
      $g = [regex]::Match($b, 'GPS\s*\(\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)'); if (-not $g.Success) { continue }
      $lon = ToD $g.Groups[1].Value; $lat = ToD $g.Groups[2].Value
      if ([Math]::Abs($lat) -gt 90) { $tmp = $lat; $lat = $lon; $lon = $tmp }
    }
    if ([Math]::Abs($lat) -lt 0.0001 -and [Math]::Abs($lon) -lt 0.0001) { continue }
    $tm = [regex]::Match($b, '(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?)'); $when = $null
    if ($tm.Success) { $d = [DateTime]::MinValue; if ([DateTime]::TryParse(($tm.Groups[1].Value -replace ',', '.'), [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$d)) { $when = $d } }
    [void]$pts.Add([pscustomobject]@{
        frame = Find-Field $b ('FrameCnt\s*[:=]\s*' + $num); when = $when; lat = $lat; lon = $lon
        rel = Find-Field $b ('rel_alt\s*[:=]\s*' + $num); abs = Find-Field $b ('abs_alt\s*[:=]\s*' + $num)
        yaw = Find-Field $b ('gb_yaw\s*[:=]\s*' + $num); pitch = Find-Field $b ('gb_pitch\s*[:=]\s*' + $num)
      })
  }
  return , $pts
}
function Find-Ffmpeg {
  if ($FfmpegPath -and (Test-Path -LiteralPath $FfmpegPath)) { return $FfmpegPath }
  $hit = Get-ChildItem -LiteralPath 'C:\NovakGS_Work\99_Tools' -Recurse -File -Filter 'ffmpeg.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($hit) { return $hit.FullName }
  $cmd = Get-Command ffmpeg -ErrorAction SilentlyContinue; if ($cmd) { return $cmd.Source }
  return $null
}
function Get-VideoSubtitles([string]$exe, [string]$file) {
  $psi = New-Object Diagnostics.ProcessStartInfo
  $psi.FileName = $exe; $psi.Arguments = '-nostdin -v error -i "' + $file + '" -map 0:s:0 -f srt -'
  $psi.UseShellExecute = $false; $psi.RedirectStandardOutput = $true; $psi.RedirectStandardError = $true; $psi.CreateNoWindow = $true
  $psi.StandardOutputEncoding = [Text.Encoding]::UTF8
  $proc = [Diagnostics.Process]::Start($psi)
  $errTask = $proc.StandardError.ReadToEndAsync()
  $txt = $proc.StandardOutput.ReadToEnd(); $proc.WaitForExit(); [void]$errTask.Wait()
  return $txt
}
$roots = @($JobFolder); if ($VideoFolder -and (Test-Path -LiteralPath $VideoFolder)) { $roots += $VideoFolder }
$vids = @(); $seenSize = @{}; $dupes = 0
foreach ($r in $roots) {
  foreach ($v in @(Get-ChildItem -LiteralPath $r -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -match '^\.(mp4|mov)$' } | Sort-Object FullName)) {
    if ($seenSize.ContainsKey($v.Length)) { $dupes++; continue }; $seenSize[$v.Length] = $true; $vids += $v
  }
}
$srts = @(); foreach ($r in $roots) { $srts += @(Get-ChildItem -LiteralPath $r -Recurse -File -ErrorAction SilentlyContinue | Where-Object { $_.Extension -match '^\.srt$' }) }
$ff = Find-Ffmpeg
$tracks = @(); $frameSets = @(); $noTelemetry = @()
function Add-Track([string]$label, [string]$from, $pts) {
  $n = $pts.Count
  $thin = @(); $step = [Math]::Max(1, [int][Math]::Ceiling($n / 400.0))
  for ($k = 0; $k -lt $n; $k += $step) { $q = $pts[$k]; $thin += , @([Math]::Round($q.lon, 7), [Math]::Round($q.lat, 7), $(if ($q.rel -ne $null) { [Math]::Round($q.rel, 1) } else { $null })) }
  $q = $pts[$n - 1]; $thin += , @([Math]::Round($q.lon, 7), [Math]::Round($q.lat, 7), $(if ($q.rel -ne $null) { [Math]::Round($q.rel, 1) } else { $null }))
  $a = $pts[0]; $z = $pts[$n - 1]
  $secs = $null; if ($a.when -and $z.when) { $secs = [Math]::Round(($z.when - $a.when).TotalSeconds, 1) }
  $script:tracks += [ordered]@{
    video = $label; file = $from; frames = $n; seconds = $secs; hasYaw = (@($pts | Where-Object { $_.yaw -ne $null } | Select-Object -First 1).Count -gt 0)
    startAglFt = $(if ($a.rel -ne $null) { [Math]::Round($a.rel * 3.28084) } else { $null }); endAglFt = $(if ($z.rel -ne $null) { [Math]::Round($z.rel * 3.28084) } else { $null })
    path = $thin
  }
  $script:frameSets += , @($label, $pts)
}
if ($ff) {
  foreach ($v in $vids) {
    Write-Host ("Reading flight data: {0}" -f $v.Name)
    $txt = ''; try { $txt = Get-VideoSubtitles $ff $v.FullName } catch { $txt = '' }
    $pts = Read-DjiTelemetry $txt
    if ($pts.Count -gt 1) { Add-Track $v.BaseName $v.FullName $pts } else { $noTelemetry += $v.FullName }
  }
}
foreach ($s in $srts) {
  if (@($tracks | Where-Object { $_.video -eq $s.BaseName }).Count) { continue }
  $pts = Read-DjiTelemetry ([IO.File]::ReadAllText($s.FullName))
  if ($pts.Count -gt 1) { Add-Track $s.BaseName $s.FullName $pts }
}

# ---------------------------------------------------------------- match each still to the frame taken at the same spot
$unmatched = @()
foreach ($o in $photos) {
  if ($o.lat -eq $null) { continue }
  $cosL = [Math]::Cos($o.lat * [Math]::PI / 180)
  $best = $null; $bestD = [double]::MaxValue; $near = New-Object System.Collections.ArrayList
  $taken = $null; if ($o.taken) { $taken = [DateTime]::Parse($o.taken, [Globalization.CultureInfo]::InvariantCulture) }
  foreach ($fs in $frameSets) {
    $label = $fs[0]
    foreach ($q in $fs[1]) {
      $dx = ($q.lon - $o.lon) * $cosL * 111320.0; $dy = ($q.lat - $o.lat) * 110540.0; $d = [Math]::Sqrt($dx * $dx + $dy * $dy)
      if ($d -lt $bestD) { $bestD = $d; $best = @($label, $q) }
      if ($d -le 5.0) { [void]$near.Add(@($label, $q, $d)) }
    }
  }
  $pick = $null; $method = $null
  if ($taken) {
    $tBest = $null; $tGap = [double]::MaxValue
    foreach ($c in $near) { if ($c[1].when) { $gap = [Math]::Abs(($c[1].when - $taken).TotalSeconds); if ($gap -le 2 -and $gap -lt $tGap) { $tGap = $gap; $tBest = $c } } }
    if ($tBest) { $pick = $tBest; $method = 'gps+time' }
  }
  if (-not $pick -and $best -and $bestD -le $MatchMeters) { $pick = @($best[0], $best[1], $bestD); $method = 'gps' }
  if (-not $pick) {
    $o['match'] = [ordered]@{ method = 'none'; nearestM = $(if ($best) { [Math]::Round($bestD, 2) } else { $null }); nearestVideo = $(if ($best) { $best[0] } else { $null }) }
    $unmatched += ("{0}: nearest video frame {1}" -f $o.source, $(if ($best) { [string]::Format([Globalization.CultureInfo]::InvariantCulture, '{0:0.0} m away ({1})', $bestD, $best[0]) } else { 'none (no video flight data read)' }))
    continue
  }
  $q = $pick[1]
  # frames near the same spot facing other ways (drone turning on the spot) make the heading uncertain
  $spread = 0.0
  if ($q.yaw -ne $null) { foreach ($c in $near) { if ($c[0] -eq $pick[0] -and $c[2] -le ($pick[2] + 0.5) -and $c[1].yaw -ne $null) { $dd = [Math]::Abs((($c[1].yaw - $q.yaw + 540) % 360) - 180); if ($dd -gt $spread) { $spread = $dd } } } }
  if ($q.yaw -ne $null) { $o.yaw = [Math]::Round($q.yaw, 1) }; if ($q.pitch -ne $null) { $o.pitch = [Math]::Round($q.pitch, 1) }
  if ($q.rel -ne $null) { $o.altRel = [Math]::Round($q.rel, 1) }
  $o['match'] = [ordered]@{ method = $method; video = $pick[0]; frame = $q.frame; distM = [Math]::Round($pick[2], 2); frameTime = $(if ($q.when) { $q.when.ToString('s') } else { $null }); yawSpreadDeg = [Math]::Round($spread, 1); uncertain = ($spread -gt 20) }
}
foreach ($pair in $borrow) {
  $o = $pair[0]; $c = $pair[1]
  foreach ($k in 'lat', 'lon', 'altAbs', 'altRel', 'yaw', 'pitch', 'flightYaw', 'match') { if ($c.Contains($k)) { $o[$k] = $c[$k] } }
  $o['src'] = 'same number as ' + $c.source
}
foreach ($o in $photos) { if ($o.lat -ne $null -and $o.yaw -eq $null) { $missing += "$($o.f): GPS but no camera heading" } }

$out = [ordered]@{ made = (Get-Date).ToString('s'); photos = $photos; tracks = $tracks }
$work = Join-Path $env:TEMP 'pw-positions'; New-Item -ItemType Directory -Path $work -Force | Out-Null
$jsonFile = Join-Path $work 'positions.json'
[IO.File]::WriteAllText($jsonFile, ($out | ConvertTo-Json -Depth 8 -Compress), (New-Object Text.UTF8Encoding $false))

# ---------------------------------------------------------------- summary to paste back
$inv = [Globalization.CultureInfo]::InvariantCulture
Write-Host ''; Write-Host '=== PW photo positions ===' -ForegroundColor Cyan
foreach ($o in $photos) {
  $ll = if ($o.lat -ne $null) { [string]::Format($inv, '{0:0.000000},{1:0.000000}', $o.lat, $o.lon) } else { 'no GPS' }
  $mt = ''; if ($o.Contains('match') -and $o.match) { $mm = $o.match; if ($mm.method -eq 'none') { $mt = 'no frame match' } else { $mt = [string]::Format($inv, '{0} frame {1}, {2} m, {3}{4}', $mm.video, $mm.frame, $mm.distM, $mm.method, $(if ($mm.uncertain) { ', HEADING UNCERTAIN' } else { '' })) } }
  Write-Host ([string]::Format($inv, '{0} | {1} | AGL m {2} | yaw {3} | pitch {4} | {5}', $o.f, $ll, $o.altRel, $o.yaw, $o.pitch, $mt))
}
Write-Host ("Photos: {0}, with GPS: {1}, with heading: {2}" -f $photos.Count, @($photos | Where-Object { $_.lat -ne $null }).Count, @($photos | Where-Object { $_.yaw -ne $null }).Count)
if ($missing.Count) { Write-Host 'Missing:' -ForegroundColor Yellow; $missing | ForEach-Object { Write-Host "  $_" } }
if ($unmatched.Count) { Write-Host 'Stills with no matching video frame:' -ForegroundColor Yellow; $unmatched | ForEach-Object { Write-Host "  $_" } }
Write-Host ''
Write-Host ("ffmpeg: {0}" -f $(if ($ff) { $ff } else { 'NOT FOUND (video flight data not read)' }))
Write-Host ("Videos read: {0} (skipped {1} same-size copies); .SRT files: {2}" -f $vids.Count, $dupes, $srts.Count)
foreach ($t in $tracks) { Write-Host ([string]::Format($inv, '  track: {0} | {1} frames | {2} s | start {3} ft, end {4} ft AGL | camera direction: {5}', $t.video, $t.frames, $t.seconds, $t.startAglFt, $t.endAglFt, $(if ($t.hasYaw) { 'yes' } else { 'no' }))) }
if ($noTelemetry.Count) { Write-Host ("Videos with no flight data inside: {0}" -f $noTelemetry.Count); $noTelemetry | Select-Object -First 30 | ForEach-Object { Write-Host "  $_" } }
Write-Host "Saved: $jsonFile"
if ($Upload) { $script:Key = Read-UploadKey; Send-Small ($Prefix + 'positions.json') ([IO.File]::ReadAllBytes($jsonFile)) 'application/json'; Write-Host 'Uploaded positions.json beside the gallery.' -ForegroundColor Green }
