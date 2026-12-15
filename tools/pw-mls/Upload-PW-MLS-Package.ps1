<#
  Upload PW MLS Package.ps1  (Novak Geospatial Solutions, Dec 15 2026)
  Puts the Peaceful Waters (26-244) MLS-ready photos and videos in the MLS-Ready Media Package card on
  Travis's portal (novakgs.com/clientportal/united-country/). Reads Final Media MLS Ready; changes nothing there.
  - Photos: Aerial Photos\Clean\*.jpg (top folder only) and Aerial Photos\Parceled\*.jpg
    (Clean\With Parcel Boundary is the same set as Parceled, so it is left out). Uploaded as they are.
  - Videos: MP4\Clean\*.mp4 and MP4\Parceled\*.mp4, uploaded as they are.
  - Two ZIPs (all photos, all videos; stored, not recompressed), small thumbnails for the panel, and mls.json (last).
  - Parcel Overlay Summary.txt and the tool's report are left out.
  R2 keys: hamele-26-244/downloads/mls/... (files and ZIPs), hamele-26-244/mls/... (thumbnails, mls.json)
  Run:  powershell -ExecutionPolicy Bypass -File "C:\NovakGS_Work\99_Tools\Upload PW MLS Package.ps1" [-DryRun]
  Needs about 1.6 GB free on the C: drive for the two ZIPs while it runs (deleted at the end).
#>
param(
  [string]$MlsFolder = 'C:\NovakGS_Work\01_Active\26-244_UCMLP_Peaceful-Waters-LLC\02_Processing\Final Media MLS Ready',
  [string]$KeyFile = 'C:\NovakGS_Work\99_Tools\_secrets\r2_upload_key.ini',
  [string]$Job = 'hamele-26-244',
  [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Net.Http
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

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
function Get-FileSha256Hex([string]$p) { $h = [Security.Cryptography.SHA256]::Create(); $s = [IO.File]::OpenRead($p); try { return (-join ($h.ComputeHash($s) | ForEach-Object { $_.ToString('x2') })) } finally { $s.Dispose(); $h.Dispose() } }
$script:Http = New-Object System.Net.Http.HttpClient; $script:Http.Timeout = [TimeSpan]::FromHours(6)
function Send-R2File([string]$objectKey, [string]$file, [string]$type, [string]$downloadName) {
  $hash = Get-FileSha256Hex $file
  $extra = @{ 'content-type' = $type }
  if ($downloadName) { $extra['content-disposition'] = 'attachment; filename="' + ($downloadName -replace '[^\x20-\x7E]', '_' -replace '"', '') + '"' }
  for ($try = 1; $try -le 3; $try++) {
    $s = New-SignedRequest $script:Key 'PUT' $objectKey $hash $extra
    $stream = [IO.File]::OpenRead($file)
    try {
      $msg = New-Object System.Net.Http.HttpRequestMessage ([System.Net.Http.HttpMethod]::Put, $s.Url)
      $msg.Content = New-Object System.Net.Http.StreamContent ($stream, 1048576)
      $msg.Content.Headers.ContentLength = $stream.Length
      foreach ($k in $s.Headers.Keys) {
        if ($k -eq 'host') { continue }
        if ($k -in 'content-type', 'content-disposition') { [void]$msg.Content.Headers.TryAddWithoutValidation($k, $s.Headers[$k]) } else { [void]$msg.Headers.TryAddWithoutValidation($k, $s.Headers[$k]) }
      }
      $r = $script:Http.SendAsync($msg).GetAwaiter().GetResult()
      if ($r.IsSuccessStatusCode) { return }
      $body = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult()
      Write-Host ("  try {0} failed: HTTP {1} {2}" -f $try, [int]$r.StatusCode, ($body -replace '\s+', ' ')) -ForegroundColor Yellow
    } catch { Write-Host ("  try {0} failed: {1}" -f $try, $_.Exception.Message) -ForegroundColor Yellow }
    finally { $stream.Dispose() }
    Start-Sleep -Seconds (5 * $try)
  }
  throw "Upload failed: $objectKey"
}

# ---------------------------------------------------------------- thumbnails (600 px, upright, on white)
$jpegCodec = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
function Save-Thumb([string]$file, [string]$path) {
  $src = [Drawing.Image]::FromFile($file)
  try {
    if ($src.PropertyIdList -contains 0x0112) {
      $o = [BitConverter]::ToUInt16($src.GetPropertyItem(0x0112).Value, 0)
      $flip = @{ 2 = 'RotateNoneFlipX'; 3 = 'Rotate180FlipNone'; 4 = 'Rotate180FlipX'; 5 = 'Rotate90FlipX'; 6 = 'Rotate90FlipNone'; 7 = 'Rotate270FlipX'; 8 = 'Rotate270FlipNone' }[[int]$o]
      if ($flip) { $src.RotateFlip([Drawing.RotateFlipType]$flip) }
    }
    $scale = [Math]::Min(1.0, 600.0 / [Math]::Max($src.Width, $src.Height))
    $w = [int][Math]::Round($src.Width * $scale); $h = [int][Math]::Round($src.Height * $scale)
    $t = New-Object Drawing.Bitmap $w, $h, ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [Drawing.Graphics]::FromImage($t); $g.Clear([Drawing.Color]::White)
    $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'; $g.PixelOffsetMode = 'HighQuality'
    $g.DrawImage($src, 0, 0, $w, $h); $g.Dispose()
    $ep = New-Object Drawing.Imaging.EncoderParameters 1
    $ep.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality, [long]80)
    $t.Save($path, $jpegCodec, $ep); $ep.Dispose(); $t.Dispose()
  } finally { $src.Dispose() }
}

# ---------------------------------------------------------------- gather
function Get-Files([string]$sub, [string]$pattern) {
  $d = Join-Path $MlsFolder $sub
  if (-not (Test-Path -LiteralPath $d)) { Write-Host "  (no folder: $sub)" -ForegroundColor Yellow; return @() }
  return @(Get-ChildItem -LiteralPath $d -File | Where-Object { $_.Extension -match $pattern } | Sort-Object Name)
}
$MlsGroups = @(
  @{ id = 'photos';        kind = 'photo'; title = 'Photos Without Parcel Boundary'; zipDir = 'Photos Without Parcel Boundary'; files = (Get-Files 'Aerial Photos\Clean' '^\.jpe?g$') },
  @{ id = 'photos-parcel'; kind = 'photo'; title = 'Photos With Parcel Boundary';    zipDir = 'Photos With Parcel Boundary';    files = (Get-Files 'Aerial Photos\Parceled' '^\.jpe?g$') },
  @{ id = 'videos';        kind = 'video'; title = 'Videos Without Parcel Boundary'; zipDir = 'Videos Without Parcel Boundary'; files = (Get-Files 'MP4\Clean' '^\.mp4$') },
  @{ id = 'videos-parcel'; kind = 'video'; title = 'Videos With Parcel Boundary';    zipDir = 'Videos With Parcel Boundary';    files = (Get-Files 'MP4\Parceled' '^\.mp4$') }
)
foreach ($g in $MlsGroups) { Write-Host ("{0}: {1} files, {2:N1} MB" -f $g.title, $g.files.Count, ((($g.files | Measure-Object Length -Sum).Sum) / 1MB)) }
if (-not ($MlsGroups | Where-Object { $_.files.Count })) { throw "Nothing found under $MlsFolder" }

$work = Join-Path $env:TEMP 'pw-mls'
if (Test-Path $work) { Remove-Item -LiteralPath $work -Recurse -Force }
New-Item -ItemType Directory -Path $work -Force | Out-Null

$uploads = New-Object System.Collections.ArrayList   # @{ Key; File; Type; Name }
$mgroups = @()
foreach ($g in $MlsGroups) {
  if (-not $g.files.Count) { continue }
  $items = @()
  foreach ($f in $g.files) {
    $fkey = "downloads/mls/$($g.id)/$($f.Name)"
    $type = $(if ($g.kind -eq 'video') { 'video/mp4' } else { 'image/jpeg' })
    [void]$uploads.Add(@{ Key = $fkey; File = $f.FullName; Type = $type; Name = $f.Name })
    $it = [ordered]@{ f = $fkey; b = $f.Length }
    if ($g.kind -eq 'photo') {
      New-Item -ItemType Directory -Path (Join-Path $work "thumbs\$($g.id)") -Force | Out-Null
      $tf = Join-Path $work ("thumbs\{0}\{1}.jpg" -f $g.id, [IO.Path]::GetFileNameWithoutExtension($f.Name))
      Save-Thumb $f.FullName $tf
      $tkey = "mls/thumbs/$($g.id)/" + [IO.Path]::GetFileName($tf)
      [void]$uploads.Add(@{ Key = $tkey; File = $tf; Type = 'image/jpeg'; Name = $null })
      $it['t'] = $tkey
    }
    $items += $it
  }
  $mgroups += [ordered]@{ id = $g.id; kind = $g.kind; title = $g.title; items = $items }
}

# ---------------------------------------------------------------- ZIPs (stored, no recompression)
function New-Zip([string]$path, $groups) {
  $fs = [IO.File]::Open($path, [IO.FileMode]::Create)
  $zip = New-Object IO.Compression.ZipArchive ($fs, [IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($g in $groups) { foreach ($f in $g.files) { [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, ($g.zipDir + '/' + $f.Name), [IO.Compression.CompressionLevel]::NoCompression) } }
  } finally { $zip.Dispose(); $fs.Dispose() }
}
$zips = @()
$zp = @($MlsGroups | Where-Object { $_.kind -eq 'photo' -and $_.files.Count }); $zv = @($MlsGroups | Where-Object { $_.kind -eq 'video' -and $_.files.Count })
if ($zp.Count) {
  $z = Join-Path $work 'PeacefulWaters_MLS_Photos.zip'; Write-Host 'Making the photos ZIP...'; New-Zip $z $zp
  [void]$uploads.Add(@{ Key = 'downloads/mls/PeacefulWaters_MLS_Photos.zip'; File = $z; Type = 'application/zip'; Name = 'PeacefulWaters_MLS_Photos.zip' })
  $zips += [ordered]@{ f = 'downloads/mls/PeacefulWaters_MLS_Photos.zip'; label = 'Download All Photos'; b = (Get-Item -LiteralPath $z).Length }
}
if ($zv.Count) {
  $z = Join-Path $work 'PeacefulWaters_MLS_Videos.zip'; Write-Host 'Making the videos ZIP (large, takes a few minutes)...'; New-Zip $z $zv
  [void]$uploads.Add(@{ Key = 'downloads/mls/PeacefulWaters_MLS_Videos.zip'; File = $z; Type = 'application/zip'; Name = 'PeacefulWaters_MLS_Videos.zip' })
  $zips += [ordered]@{ f = 'downloads/mls/PeacefulWaters_MLS_Videos.zip'; label = 'Download All Videos'; b = (Get-Item -LiteralPath $z).Length }
}
$manifest = [ordered]@{ made = (Get-Date).ToString('s'); groups = $mgroups; zips = $zips }
$jsonFile = Join-Path $work 'mls.json'
[IO.File]::WriteAllText($jsonFile, ($manifest | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))

$mb = [Math]::Round((($uploads | ForEach-Object { (Get-Item -LiteralPath $_.File).Length }) | Measure-Object -Sum).Sum / 1MB, 1)
Write-Host ("Ready: {0} files ({1} MB) plus mls.json. Work folder: {2}" -f $uploads.Count, $mb, $work)
if ($DryRun) { Write-Host 'Dry run: nothing uploaded. Delete the work folder when done, or run again without -DryRun.' -ForegroundColor Cyan; exit 0 }

$script:Key = Read-UploadKey
$i = 0
foreach ($u in $uploads) {
  $i++; Write-Host ("Uploading {0}/{1}: {2} ({3:N1} MB)" -f $i, $uploads.Count, $u.Key, ((Get-Item -LiteralPath $u.File).Length / 1MB))
  Send-R2File ("$Job/" + $u.Key) $u.File $u.Type $u.Name
}
Send-R2File "$Job/mls/mls.json" $jsonFile 'application/json' $null
Remove-Item -LiteralPath $work -Recurse -Force
$np = ($mgroups | Where-Object { $_.kind -eq 'photo' } | ForEach-Object { $_.items.Count } | Measure-Object -Sum).Sum
$nv = ($mgroups | Where-Object { $_.kind -eq 'video' } | ForEach-Object { $_.items.Count } | Measure-Object -Sum).Sum
Write-Host ("Done: {0} photos and {1} videos in the MLS-Ready Media Package, plus {2} ZIPs." -f $np, $nv, $zips.Count) -ForegroundColor Green
