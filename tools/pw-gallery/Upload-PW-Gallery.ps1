<#
  Upload PW Gallery.ps1  (Novak Geospatial Solutions, Dec 15 2026)
  Puts the Peaceful Waters (26-244) aerial photos on the listing page gallery.
  - Clean:    Final Media\Aerial Photos\Clean\*.jpg (top folder only), uploaded as-is, full resolution.
  - Parceled: Final Media\Aerial Photos\Parceled\*.tif, saved as full-size JPEG (quality 92), then uploaded.
  - Makes a 1000 px thumbnail of each for the grid, and gallery.json (uploaded last).
  - No videos. Nothing else on the listing changes.
  R2 keys: _listings/UCHP/peaceful-waters/gallery/{clean,parceled,thumbs/...}/...
  Run:  powershell -ExecutionPolicy Bypass -File "C:\NovakGS_Work\99_Tools\Upload PW Gallery.ps1" [-DryRun]
#>
param(
  [string]$MediaFolder = 'C:\NovakGS_Work\01_Active\26-244_UCMLP_Peaceful-Waters-LLC\02_Processing\Final Media\Aerial Photos',
  [string]$KeyFile = 'C:\NovakGS_Work\99_Tools\_secrets\r2_upload_key.ini',
  [string]$Prefix = '_listings/UCHP/peaceful-waters/gallery/',
  [switch]$DryRun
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
$script:Http = New-Object System.Net.Http.HttpClient; $script:Http.Timeout = [TimeSpan]::FromMinutes(30)
function Send-R2([string]$objectKey, [byte[]]$bytes, [string]$type) {
  for ($try = 1; $try -le 3; $try++) {
    $s = New-SignedRequest $script:Key 'PUT' $objectKey (Get-Sha256Hex $bytes) @{ 'content-type' = $type }
    $msg = New-Object System.Net.Http.HttpRequestMessage ([System.Net.Http.HttpMethod]::Put, $s.Url)
    $msg.Content = New-Object System.Net.Http.ByteArrayContent (, $bytes)
    foreach ($k in $s.Headers.Keys) {
      if ($k -eq 'host') { continue }
      if ($k -eq 'content-type') { [void]$msg.Content.Headers.TryAddWithoutValidation($k, $s.Headers[$k]) } else { [void]$msg.Headers.TryAddWithoutValidation($k, $s.Headers[$k]) }
    }
    $r = $script:Http.SendAsync($msg).GetAwaiter().GetResult()
    if ($r.IsSuccessStatusCode) { return }
    $body = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult()
    Write-Host ("  try {0} failed: HTTP {1} {2}" -f $try, [int]$r.StatusCode, ($body -replace '\s+', ' ')) -ForegroundColor Yellow
    Start-Sleep -Seconds (3 * $try)
  }
  throw "Upload failed: $objectKey"
}

# ---------------------------------------------------------------- images
$jpegCodec = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
function Save-Jpeg([Drawing.Image]$img, [string]$path, [int]$q) {
  $ep = New-Object Drawing.Imaging.EncoderParameters 1
  $ep.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality, [long]$q)
  $img.Save($path, $jpegCodec, $ep); $ep.Dispose()
}
function Get-Oriented([string]$file) {
  # loads the image upright (EXIF orientation applied), on white (no transparency)
  $src = [Drawing.Image]::FromFile($file)
  try {
    if ($src.PropertyIdList -contains 0x0112) {
      $o = [BitConverter]::ToUInt16($src.GetPropertyItem(0x0112).Value, 0)
      $flip = @{ 2 = 'RotateNoneFlipX'; 3 = 'Rotate180FlipNone'; 4 = 'Rotate180FlipX'; 5 = 'Rotate90FlipX'; 6 = 'Rotate90FlipNone'; 7 = 'Rotate270FlipX'; 8 = 'Rotate270FlipNone' }[[int]$o]
      if ($flip) { $src.RotateFlip([Drawing.RotateFlipType]$flip) }
    }
    $bmp = New-Object Drawing.Bitmap $src.Width, $src.Height, ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [Drawing.Graphics]::FromImage($bmp); $g.Clear([Drawing.Color]::White)
    $g.DrawImage($src, 0, 0, $src.Width, $src.Height); $g.Dispose()
    return $bmp
  } finally { $src.Dispose() }
}
function Save-Thumb([Drawing.Bitmap]$bmp, [string]$path) {
  $scale = [Math]::Min(1.0, 1000.0 / [Math]::Max($bmp.Width, $bmp.Height))
  $w = [int][Math]::Round($bmp.Width * $scale); $h = [int][Math]::Round($bmp.Height * $scale)
  $t = New-Object Drawing.Bitmap $w, $h, ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [Drawing.Graphics]::FromImage($t)
  $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'; $g.PixelOffsetMode = 'HighQuality'
  $g.DrawImage($bmp, 0, 0, $w, $h); $g.Dispose()
  Save-Jpeg $t $path 80; $t.Dispose()
}

# ---------------------------------------------------------------- build
$clean = @(Get-ChildItem -LiteralPath (Join-Path $MediaFolder 'Clean') -File | Where-Object { $_.Extension -match '^\.jpe?g$' } | Sort-Object Name)
$parc = @(Get-ChildItem -LiteralPath (Join-Path $MediaFolder 'Parceled') -File | Where-Object { $_.Extension -match '^\.tiff?$' } | Sort-Object Name)
Write-Host ("Found {0} clean JPGs and {1} parceled TIFs." -f $clean.Count, $parc.Count)
if (-not $clean.Count -and -not $parc.Count) { throw "No photos found under $MediaFolder" }

$work = Join-Path $env:TEMP 'pw-gallery'
if (Test-Path $work) { Remove-Item -LiteralPath $work -Recurse -Force }
New-Item -ItemType Directory -Path (Join-Path $work 'parceled'), (Join-Path $work 'thumbs\parceled'), (Join-Path $work 'thumbs\clean') -Force | Out-Null

$uploads = New-Object System.Collections.ArrayList   # @{ Key; File }
function Add-Item($group, $fullFile, $fullName, $alt) {
  $bmp = Get-Oriented $fullFile
  try { $tf = Join-Path $work ("thumbs\{0}\{1}.jpg" -f $group, [IO.Path]::GetFileNameWithoutExtension($fullName)); Save-Thumb $bmp $tf; $w = $bmp.Width; $h = $bmp.Height } finally { $bmp.Dispose() }
  $tname = [IO.Path]::GetFileName($tf)
  [void]$uploads.Add(@{ Key = "$group/$fullName"; File = $fullFile })
  [void]$uploads.Add(@{ Key = "thumbs/$group/$tname"; File = $tf })
  return [ordered]@{ f = "$group/$fullName"; t = "thumbs/$group/$tname"; w = $w; h = $h; b = (Get-Item -LiteralPath $fullFile).Length; alt = $alt }
}
$pItems = @(); $n = 0
foreach ($f in $parc) {
  $n++; Write-Host ("Parceled {0}/{1}: {2}" -f $n, $parc.Count, $f.Name)
  $jpgName = ([IO.Path]::GetFileNameWithoutExtension($f.Name)) + '.jpg'
  $jpg = Join-Path $work "parceled\$jpgName"
  $bmp = Get-Oriented $f.FullName; try { Save-Jpeg $bmp $jpg 92 } finally { $bmp.Dispose() }
  $pItems += (Add-Item 'parceled' $jpg $jpgName ("Peaceful Waters aerial photo $n with parcel boundary"))
}
$cItems = @(); $n = 0
foreach ($f in $clean) {
  $n++; Write-Host ("Clean {0}/{1}: {2}" -f $n, $clean.Count, $f.Name)
  $cItems += (Add-Item 'clean' $f.FullName $f.Name ("Peaceful Waters aerial photo $n"))
}
$manifest = [ordered]@{ made = (Get-Date).ToString('s'); groups = @(
  [ordered]@{ id = 'parceled'; title = 'Aerial Photos With Parcel Boundary'; items = $pItems },
  [ordered]@{ id = 'clean'; title = 'Aerial Photos Without Parcel Boundary'; items = $cItems }) }
$json = $manifest | ConvertTo-Json -Depth 6
$jsonFile = Join-Path $work 'gallery.json'; [IO.File]::WriteAllText($jsonFile, $json, (New-Object Text.UTF8Encoding $false))

$mb = [Math]::Round((($uploads | ForEach-Object { (Get-Item -LiteralPath $_.File).Length }) | Measure-Object -Sum).Sum / 1MB, 1)
Write-Host ("Ready: {0} files ({1} MB) plus gallery.json. Work folder: {2}" -f $uploads.Count, $mb, $work)
if ($DryRun) { Write-Host 'Dry run: nothing uploaded.' -ForegroundColor Cyan; exit 0 }

$script:Key = Read-UploadKey
$i = 0
foreach ($u in $uploads) {
  $i++; Write-Host ("Uploading {0}/{1}: {2}" -f $i, $uploads.Count, $u.Key)
  Send-R2 ($Prefix + $u.Key) ([IO.File]::ReadAllBytes($u.File)) 'image/jpeg'
}
Send-R2 ($Prefix + 'gallery.json') ([IO.File]::ReadAllBytes($jsonFile)) 'application/json'
Write-Host ("Done: {0} photos in the gallery ({1} with parcel boundary, {2} without)." -f ($pItems.Count + $cItems.Count), $pItems.Count, $cItems.Count) -ForegroundColor Green
