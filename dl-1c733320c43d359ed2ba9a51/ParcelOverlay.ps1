<#
  PARCEL OVERLAY  (version 1.1.5)
  Novak Geospatial Solutions™, a BUCK2NINETY LLC company

  Draws the parcel boundary onto a job's aerial photos (DJI DNG or JPG) before you edit them in Lightroom,
  and onto its drone videos (DJI MP4 or MOV), frame by frame as the drone moves.
  The originals are never changed. Marked copies go in a new folder inside the folder they came from:
  <job>\02_Processing\Aerials\With Parcel Boundary  (16-bit TIFFs that Lightroom imports and edits;
  videos come out the same size, frame rate and kind of video as the original).

  =====================================================================================
   WHAT YOU DO (YOU) AND WHAT RUNS ITSELF (*automated*)
  =====================================================================================
   Before:  Put the aerial photos (DNG) and any videos (MP4) in <job>\02_Processing\Aerials
            (videos can also go in <job>\02_Processing\Video) and the parcel boundary
            (KML, KMZ, SHP, GPKG or GeoJSON) in the job's planning folder (01_Planning or 00_Planning).

   1. Double-click Parcel Overlay on your desktop.                             YOU
   2. Pick the folder of pictures to mark (photos and any videos in it).       YOU
      If the job has more than one boundary file, pick it, click Draw Boundary.
      Faster: drag the pictures folder onto the icon (no question then).
   3. Reads each photo's GPS position, camera angles, laser range and lens     *automated*
      data, and each video's flight data (position, height and camera angles
      for every frame), gets ground heights (USGS lidar, else the job's DTM),
      and places the boundary on every photo and video.
   4. A window shows each photo, and one frame of each video, with the line.   YOU
      If the line sits off the property line (the drone's compass is often
      off by a degree or so), drag it into place. On a video, [ and ] make
      the line smaller or bigger if its size is off. Your nudge is used for
      the whole video. Next, then Make the Photos (or Make the Copies) last.
   5. Draws the boundary on each full-size photo and saves 16-bit TIFFs with   *automated*
      the photo's date, camera and GPS; draws it on every frame of each
      video; then opens the folder(s).
   6. Import the photos into Lightroom; play the videos to check them.          YOU

  -------------------------------------------------------------------------------------
   FIRST TIME ONLY (and again when you get a new version of this file)
  -------------------------------------------------------------------------------------
   A. Right-click this file and choose Run with PowerShell.                    YOU
   B. Copies itself to C:\NovakGS_Work\99_Tools, unblocks itself, puts the
      Parcel Overlay shortcut (with its icon) on your desktop, and installs
      the engine. Uses the Python that comes with QGIS.                        *automated*
   C. Reading DNGs needs rawpy (LibRaw), a free photo-decoding library. The
      first time, a box asks before it downloads it (about 1 MB) into
      99_Tools\ParcelOverlay\pylib. Nothing else on the PC changes.            YOU
   D. Videos need ffmpeg, a free video tool. The first time you run it on a
      video, a box asks before it downloads it (about 39 MB, the
      imageio-ffmpeg package) into the same pylib folder.                      YOU

  -------------------------------------------------------------------------------------
   OPTIONAL SWITCHES (from PowerShell)
  -------------------------------------------------------------------------------------
     -Job 26-244              pick the job by number
     -Boundary <file>         the parcel boundary file
     -Photos <folder>         the pictures folder (otherwise it asks)
     -Videos <folder>         another folder of videos
     -NoVideos                leave videos out
     -Color FF0000            line color (hex), -Width 20  line width in pixels
     -EachParcel              draw every parcel's outline instead of the merged outline
     -NoCheck                 skip the check window
     -NoLidar                 don't download USGS ground heights
     -Install  -Root C:\NovakGS_Work
#>
[CmdletBinding(PositionalBinding = $false)]
param(
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$Paths,
  [string]$Job,
  [string]$Boundary,
  [string]$Photos,
  [string]$Videos,
  [switch]$NoVideos,
  [string]$Color = 'FF0000',
  [double]$Width = 0,
  [switch]$EachParcel,
  [switch]$NoCheck,
  [switch]$NoLidar,
  [switch]$NoOpen,
  [switch]$Install,
  [string]$Root = 'C:\NovakGS_Work'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$AppName      = 'Parcel Overlay'
$Version      = '1.1.5'
$Active       = Join-Path $Root '01_Active'
$Tools        = Join-Path $Root '99_Tools'
$Installed    = Join-Path $Tools 'ParcelOverlay.ps1'
$IconPath     = Join-Path $Tools 'ParcelOverlay.ico'
$EngineDir    = Join-Path $Tools 'ParcelOverlay'
$EngineFile   = Join-Path $EngineDir 'parcel_overlay.py'
$PyLib        = Join-Path $EngineDir 'pylib'
$WorkRoot     = Join-Path $env:LOCALAPPDATA 'NovakGS\Parcel Overlay'
$OutName      = 'With Parcel Boundary'

$VectorExt    = @('.kml', '.kmz', '.shp', '.gpkg', '.geojson')
$PhotoExt     = @('.dng', '.jpg', '.jpeg')
$VideoExt     = @('.mp4', '.mov')
$SkipDirs     = @('01_raw', '03_qc', '04_deliverables', 'parcel_clip', 'deliverables page', 'models', 'flight kmls', '$recycle.bin')
$BoundaryName = '(?i)parcel|boundar|property|tract|outline|aoi|site'
$NotBoundary  = '(?i)soil|field|contour|flight|route|mission|waypoint|gcp|check.?point|stockpile|(^|[^a-z])piles?([^a-z]|$)|cut.?fill|(^|[^a-z])(clu|csb)([^a-z]|$)|wetland|flood|hydro|timber|tree|trail|road|heat|deer'

$IconBase64 = @'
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
3Vi6KBe/OwTKOopf+8ZNy2573foNGauKX/lY755ndlpnZGE0SxAh4GbituK9i9zMQ/ceO/7UwycPeDmLwMSW5aBSqbXmmYaOzbhM
z1wu10ocm07z8TxvjD/g+YQrkgmIJLSXtmIer35PJ/11kNruYFEA3fewc+Lr33GHFiwSXmFZbiMYCLVBT7eHjGu1bLJ2TFbpNxXS
ghHP82bk3mna70xSPQzDVlHPTFI9DMMZtYl0np06ANNswUuFTmP8QGeOwHaNZ7qS3djOdnDdln7ceO0i3H7rKmy/fS31dGX4Zd+3
9ro1m3u7dRDo9/1Rz45mjSIaVzC0elPU9We/NLTFb3r8hf/31JOnjpaGnYwi13E4NfvSa4+fQ8psp6sYHDvPmFmk/oAr5vUbh7ln
AHH9bGs3lcny7Wcj/f/oU117lQh1fpm3yvJkvlEPefHCPF1/zZLR+Gr75WnySr9Jp5owiuly+VN0kh2YIq37n0lad5r+m45NJfFc
oz0jrj0zbjKkDGombUEI0VFasDGMTMZFV9HGogU5eBkLflPD8ZR63Tu2bMtnI3n/45nhP/3HiVmCaVvxn35ndcWZ09S45+7dO3Wk
jZACruui2WzOmOA0XcXg+PvJ5XJoNBqJP+CKu98AXCENoFyJq6bGt04GWtKfZiP9e/uF1786v7G76OL6rUtw640r4XmxvTaeHFKv
7GSVfu1IGUUYhvC86Rs3pv4EKeWMtnrq1JtJ/U+vn6bHzkQwnUQAZlMtOBsoJeA4NgRxKzdeJI1Ax6PTSEB7WvBM2kJcRMSoNZqJ
hCdq1EJetbGn/9Xfv/kqz67it/66d/93v2ufkN2JKQCgva34itUyv/OB06d2fOf43oxnkaVsllKiXq/PyFSz2SyCpGJwOi3AcWKn
dLVahTEadCUyf8ZhzlOBq9UqwHE3lcnAhtlxFJ59fGbp/9FPd+2FDvS1L1206o7ty/K33rCMt2xaRK6jWl1WYqk0aqvOVOnXjnaH
3kxE3UniT8oo0hj2TNdP1f+ZXsA4v2HmRiHp2HQuFwPmNA2YMDzSwLGTFezeP4Rnnj2Fw0fPo1oLoJQYdwy3mNRMkh3oLC04vRfH
cRAGQfv9UaMW8m2vXbP16hsW99uo8//8owU7S2dEU7ggY8a2Ff/rXx3aGnGOvvzPu545vP/cGS9vk+u4HCfyzBy1yGQycfq6nl5j
SIvMKpXKFQ8BAnOYCShETFDp7j+TDmNAWoKqFT969FuHD2nj4IM/OrJ+Kul/z7fdocXLpLfp+t6N+Vwm7uUWRol0ib3EadcVy4pt
z0ajMW2lHzBKqDMl/aRjU84/U9ovEKf+WpbVMVHPFP67XFJ9JigV17w//uQJ3PfAQTyz+wz2HzqPp3efxiM7juP+Bw5h997BFuNt
n28nGYGpZG/XhKaDbdtjcgfiKBFDKqLX/uDmbcVusnftjduKk0Rrd/X2tuK/9t7S2vPnlP+1z+7a0ayFkeu5kFLNqAWkjj4p5aTt
wcYjn8/H7cbqjStuCsxZJiBzYgflc2M202gHM7PjSBzYdfrkkeeqpVVrkHvTHY3VXAOoTfqHFZiPfrprL+lAb7mlf9XCZYW8JJsB
ptjTHEuZai3AwGAZJwZKGDxTxfBIGa7rwMtkJvQbHDePjlJ+07GdSv9OmoO0j02ly0xIJWQnjr201v5Ct6ZipMVaIR55/BgOHBxC
GOo2ZishBKFeD/DUswN4ctepCRK8k+pBoPNwYLpOSqm4+WrrOkTNesSLVxa63/ij116Xc2r0if/oOvHFezIHZTdIR62CIeIQ+M2f
HLl+61buevrx4aHvfOW5J21bkudlOJyhf2A612w228oqnSkfIpfLoVarIUzGjt+XYa4wZ+yHOS6MUUpNafZIKTAyXNUP33t4b9Bw
9LvfVFleXGRc44NFKv3zoG8/7B6759vuUP9i8jbfuHCj63itl18IwuDZCh587Ajue+AgvvvwETzwyBF8+6HDeGTHKex9bgSVqg85
BRPqNJW3fSwwc9EPgJafoBPim6n7TzsudW7/tOB4jQ8cGsKpMxU4zqiJkppaACBkzIifOzSEgdNlKDU6t05TgoHO0oJTJKnBY8YK
SVSvBnzdS5auv+H2VUttWUvaiotp24p//d/37d/79OCJQpdHUipuNBrTL0uisaR7DM7kPHScOPRdqVZjLekK2QNzuy9AW5LP2O8B
ZjCEpj1PDpw4uKs81L+Evfe8qbIR4WiChRSArsP86WeK+6EDfe1ti1etWLsgbzQxg0lKgcNHz+O7Dx/B8ZMl1OtxJlkao643Ixw8
ch7ffugQzp2vQwoxYS7tST8zSVTmuIR4prTfdGynqb/A7LL10khBJ2PHq+SzRaxaG5TKjWT9pkqdTvwMDJTKzTG/pT6VmRyBwMxd
gkavxy2/yngJzBybA6/+gY039PXb7rEBNN/3hz2PRhqG27MER0bbitfrrv7aZ3Y9UTrf8ItdeQrDaMZsvtQUANCR2ZDNZqGSgjdc
oXKAK2KAtHaxRSxNlBIwOsL5oRH99IOn9zbqlv75t1dWLVmr87qelHQmFX+791rnvvWIc75nATLXvWT5BiWtRK0SGCk18Mzu0wgj
A0vJCZtaCiLYlkCp0sTTu08hiPSYxI7Z2PPt8fzZjO3E+Zd2CO4k/Tcd36n9f7H1AqkpVyxkoKchYEoq50BAseC2Hd95G7FUXZZS
TpsWnCItmAqCYNz3REFTc29/NvfmH712WzHTFP/6pUKHbcX3P+E4FlzX5an6B46fQy6Xg+/7HZkNuVwubt/OL+RqwARp/sOJUyN4
6PFj+M5Dh7HjqZM4c7bCEft07EDpxHO7ykP9S8h7zxsrG9kflf4EAAb42L8V9jQqYbBl28KFS1Z0FwJfMxFICMKp02XUGyGUnFoy
GQNYSuL8+TqGh+tjxs4m6QcY7fbbCfGldf8zjU3t/9T+nemFS3MFLmViz/QTjKXp+jV9WNyfh+9HiVYxNh3WaEYUaaxb04cliwrJ
VmCjSTWdMIB0bCd+gBS2bbe6J7dDSKJaNeAtNy1edetr161y7Ap+8c/6OmgrfvDg0w+fPNjbVyAdGe5EC7BtG5ZloVarTR/CBIOE
uKLBgDkPA+49cAYPPHwER08M49SZCg4cHMJ3Hj6MgYGa3vPo2b2NutLvS6S/aZP+Ig96dpd15p+/mB/Id2n75let2SRVah9f/BK2
p/zOJKVTid5J2i8QE2knDT1SdNL9J53HaC+7zlKA0372FwpCqr5auOXGFVi/tg+WJRFFBlEU18gbw/A8G9devQTXbVk84XqdRgJS
dBoOTImvPdw67roU+BG//PXrrlu+Kp8vj0QdtxUfHmpUu3oKVKvVuZN5ZLPZVpOZ51v+fzvmNAxYq4c4eOQcQARLxa2WLCWYpKBH
Hzh5Yt8zI0N9i+G9ewrp/xefLextVPxg223LlqxY293fbIxu/GgMY/GiAryMhUiPbjzZjjQ0GEYaPT0euru9ZKyYVSYf0FkxT3xN
aqmknST0pOmvs1H/Z+PVv1gGkCKK4iYXN163DNtvW4Mbr1uGdauK2LxxAW69cQW237YGmzctbPlfxiNt+tHJerR3CZqJmNIEovFm
QPwbEAYG+aLjvuXd191SLIQdtxX/0r88/ZillJFSTLtbUPv9ZbPZVpu55ysTmNMogG0J5LIOoijxAHPcWSUKjBl6bmRvpaT0L0wj
/T/9xfxAsYvtm1+5elP8YsXnpqQwpKuYwTWbF8FSApHmCaE+rRlBEKGYd7F182LYiQZB1FmfvxQps+hE+gNoOf86keippJsNA7gS
XYBTG98YRk8xg/Vr+7BhbTc2re/D6pU9yGVtRNHUkrLV8KUDptVJl6B2OI7TCrmOX5c4KhDymk19C7e/6apZtRV/4oET+3oXFKlR
b3An/ou00GymNOEriTnNA7Atieu2LMGyJcXE1jWczTtkhTg2dNIf6l/M3nveVJ1W+l9/29Ily9Z0jZH+QMoEDNas7MFtt6zEwr4M
Mm5MRKnnO59zsH5tH172ktXo7Ymlf1p3HkXRjIVB8XWoVfTTiUMvfRE7qfwDRrv/dCrRO3UAtlcMdpJbMBtEOu60xCA0/SCunDNT
V2ICoyZLpyWynaQFA2Mdh5NpAQBAgqjRCPmlr141q7biX/3XXbuGTjdHcgWPatUadzLvTvYYvJKYUx+ANoyeHg+3bluG667uwa03
LcftN600jUF/f6Uk9PveWVm1ZM1M0n/VGOk/HoaBfFbi2s19eMXta/CyW1fhtltW4Y6XrMYrbl+LG69djnzOGX1Bk6Qft4OkH8Ko
Pe92YM8LGq0RsNTMmgUwu/BfWtmn5Jz1dp0URKOOPcLMacZpJEAI0bEfwFIKbAyMnjl0SETxLsBtqcHj56sjAzdjqTf/+LW39nbD
fmq3NWNb8TOnqPG1zzzzmBRWqFl3FJqUUiLbQcXglcLchgEJ8IMQ5UoFC/pyvHHjQmqUgnN7njx7vqdfZX7i9ZUNHE4t/a+7bcmS
pau7+huNkEkQMcb+AQFBGKBaqyOT9ZDLOli4MI+li4tYsCAL25EItUakTTKe0PB9RFrDSbIDGcD487b+EKHRbAIEKNtKxk/1B4jY
wA98KMsCJ3He6cZroxFGIZSlZhgb32ukkxp1KWYcz2AYNq3us9PP/cL+gCi5xowjAQJICIRRNOPc43uUABH8MEjGT32MYYayLWhj
EIRBK8bePoYEUa0W8PI1XT2vfNvmzY5Vnrmt+EZRfPy7g6d33HdiV77oUblcnWEVAcMGtutCKolqrdq27mj9fSUxp6JDsYBp+MhY
OXhZDxQCD997eE+1RMFP/nBt1ZIVusBt0l/mQc8+HUv/fFfdvu1Vaze5UsUPcBJOKgD4jRoKroeckxnXfJQgQUBbbgABaPohipks
MtKCYYPpIgrEjEYQoZjJwRXWtOnERIAOI9gskHczkBCtLrWTjyfoIIADCc9yk/HTlyoTGzgkkZEWRAfjjQnhCoWMtJNXb4bKQVIw
pGDTzK8JEYGVjUazAQtiYnucScZnlAUdadgkwDPIIhIE7bhgw8n46ebPICWhHRcUatiOnHy8lBTWIr79jlWbjj47dPrxB09N31b8
t+O24l//3N79qzb0LOlf7CzkwLDjWDSdckcAunMFVMplyFBDOXac/AYFm8Q093H5MScMgEAwBORCxjV2D7p7F3PWs+jZ/YNndj5w
YiCT9+z3/+DQJpKAaR0DsAb+8t8KexuVRvDWN69b9frN6/sbjYCFJybkTRER6rU6QluiUCzOuKZEAo16HYGrUCgURpMUphxP8Js+
Gsn4uIhjuvECdV2DznnIZ/Md+Rbqug6dy3Y8vsENhJ6HvFeYdi7p+CZ8NNFA0S1OO3Z0fPxnduP9ZPzM8wko3lq7YBcThj79egYi
rqfP2/kO1p8QiEJy/qnHGwO4rhJLf2L7zb946HP3HDnJjQ/9ZdfOv/v9c3eYNAN1XFvx3/94bv9XPrXr0d/74KvvtBQc185iiszy
seujutCs15G3iknatoGyMpBXsBZgzjQABqCERFc2B1dasJjwlW/s2VsZoeAn31FZdfWWsN9UwFLENhh5oIFjsvzvX88Oevmm/dbX
bLkqKxUM6SSLkFpnbnnP/QCFbBauTENz09lnBrUgRMHLwpUWeAbpDwANP0DezcQSdIbxzAyEEXIZDw6pGR5wfA9NbeBYdgfjk1wE
Q1DKhitmThgiImgOQDIdP+3wWKKTApOCM0EDGKtZxeMBkjaYQtggEM2U8ARIZSMiHxYTlJTTzokIUMpBaJpQSUPQme7ZsggRGqDQ
wHWncNhKkG4aXrukO/c/f/T2az/00a888vef6zr5utvqB97y5sZ6PQyWEtTeVvzBpzLn73vw/Nn/+urep378LVtuifyIXS9DM70T
tpuB8QPoRhNevgBjIqgOtKvLiTkMAxq4rgspFWcyFu0+cObMV+/bP5DJZ+z3v728CWL0tWIGyAL+3xfz+8+diRo337CkZ/2q3t5K
I2AIorH2XGzPVqpVSKVgO86MtjwIqNXrEELAtu2WbTzd+KbfhGaG47odjQ/CAAYMy7Y6sItjez7SGlKpGcamdq5BpKPE/u/sT2Q0
SNC0c5/2mmBoNtDMrc/oncVqumFG1Mptn27+nMyFEekO/QCCIKRAEIYdzZeEgLItNAMf0z0BIYmGKw1+1UvWrH39qzYvk6LCP/G7
/VO2Ff/YB4e2ecWs829ffObgzj2DJyzLUBCGPLPfJq4YbPo+/CAOdSVemSuGK9ASjMCG8fmvP7u3OiKCd72hsmS89BceaOCQrHzs
s/kjymnK73/tNRsyri2MNhP4axqWi6IozqvuwPZMd+3tNOUXiBN/nA5i+e3jbauz8e01753kIQCjWX1qFj0ALsbSTPUpVylkLIWM
ZcG1FMQkiT6dXqeT7cLGnJc66xLUDsd2oKMIeuYcAooM42fedfPN61d15UrlKPiVadqK/6+fHd5QL7n64//82I6Tp8tVgiaewe5p
rxis1WpgM/F9nmvMKQMwhjnn2bTn4JkzX7t/GunvAP/4hfy+wQFdv/Wm5X3brlm6olrzWY6r4Y1j/3G6ZSaT6Th23knST+ppBgh+
ECKKNGxn+vLgFGkxT6exf2B24b/2PPpOi4BaIcMLyAGIzbeY0PecOosvP/0cvvDkPjx+eADNMISlJAyPbu/dKUGn85/NeKUUjDEd
9RNIcx7SnIDp1lYQwfdDXtibd3/6nTfdYNkN+ty9+TMf/+ep2opXtrzhzmDRgX3V0me+8OzOMAym7QbUPqe0YrD2PEgTnnMNwDDj
c1+bQfoflJW/SqT/Xa/buinnOUJPurjxLsJSyhk79wCjkjYIQ2QyXuKJbZUjt/4NAJIASzBsaWCCKvIZhYzdmTTvdMuvFJ12/2nH
hfQAuNAGIEoQztea+H8PPI1P3LcTX3hyP7701AF88sGn8fFv7sBzg+dhSdHqBzCb68ymN0B7l6BO02tnozVIKahS8/m2bauWveMN
WzfYqowP/Pl0bcWHblrQn8l85b7Dx7/18JEDShoyHdyIEKKVJhx0kN58OTFnDMAY5nzOod0Hzpy559udS/+bti5bVplU+o/d02/a
hIzkYxio1eqwbQdKSQhiKGLYkuEohqMMJDGYgUogMFiz8exZB48M9uKbp5Zh5+ksBPG0et5s6/7Tl3mmzT/HY7ZlvRfaC5CIEGmD
z+3Yi8ePDAAEOJZCxrYgBeHQ2WF89pFnMVSJKyunyv2fCp02CW2fT6flwcBogVCqlc18DaLIEL/9DVdfd9XG3u5g2rbiuutPfmVo
S9T0+O8+s+PJPQdOD9tKEE//iiRzcuDYdpwmfAGM+VJh7rYHJ0IQav7Prz61t3Je+j/5jsrq6aV/Td71uq2bshlbjpQbLOVYXmWM
Qa1Wa+Vbt2Ly3H7N2B6VFG/b3GzWoShEIZeDAaMWCviRwIgvUQslhpoWzjUUaqFEyVdoaoFGKKAhoA3gnDFwlcaWvjqakZgQ6k6J
OW062ilm0/2n/f479Ue0pwHPtm+gJEKp6ePI0AgylgUBtJysAJB1LJwp13BqpIpFxbi2fTYqfXoPs9nVKG391elapUVbaT/G6UAE
RJFGVzGn3vO267b91p9+65v3P+4N/+k/Fp78zV8o3ajLYEmgtK34j/xAbdMDz7hDn/i0ffg/v7b76TUre7db1swFZQyGl82i3oig
jYGkCZHtOcHcMABmWEpQqdL0dz4zcC5X9JxffEf5qvYuKMyAcEel/+23L184nfRPCyw8zwOYISlO7Y13eGKACREDoSbUI4WSr3C2
DIwE3QjPexhqxETeiAQakUTEgDZxrJiSfCECQxBgwcBWjMgIfPFQL1xpsLrLR2gmNnLqtEqwHe32f6eqsNZ6VibDzOcEWl6PNs6m
mVF0Hazq68LjRwbgOVYr5ZfBqPkhlnTlsbgrh2iWTq3xzUE6vR/LsloNZjs1s2zb7nh7NyGIgpD5uqsW97/rjVuv+vt/27nrt/6q
d//2bY1Ft90RLNPn49AgJcv1oXePXPef9y49fd8jA6fe+KrBc9dvWdUbRmCars8XM2RiCtAVIn5gjhiAYbBtgYaG/crpwVpz40Yv
s2pJ1I0mIChu0Sw90NE9auRvPps/Ymca6gdfP7n0T+34dBtxIQS0YdRDBT8ijPgK5xoWKqHEuYZCPZQYSQg9NAKaR4lMUlIiTAxF
gFJtfoY2hSL2ExAkMUq+wr8fWIB3bR7EkmwIX1MrCSQt5e20ShAYbejRaa+AC5XmqYo9mc+AAVgy7eXPCLVpY8wMJQXeum0TAGD3
wFn4SRmvpSTWLOjGW27YiL6ch8hwx2W+7fczG0dget/ppiGdMI3UDGg0Gq2+DDPNTylBzSbxm+/csPX4YHX4q/cfHnjv/1qw44G1
p3q6u4zHYVwwZOrgJct0/rW3Nvs+/TkcO3yidHbLBr/XwMJ4rXXcncfr3uoQ/QJPBErAWhuzoNvYpEZNH8Ng4YD2H7OGTw1w46ab
+nuv27xkWbUeQIzr68Ucb+zhOE5re+hAS3xufy9O1WwERiA0Y0uFRULkgmJNoS2HqPVXmwCcevIAbMEY8RW+eLAXd204i6KjERqC
FLHzr5Mtv1LMtldAivYIwGxMhvSa4+cgCRgsV3GmUkfBdbC0Ow8lCD7ipYoMoyfr4sdu24pDZ4dxZKgEbQwWFXPYuLgXWcdGGBkI
QR13/G3HbEp90zmnjr1O+ze0twvrhNnGDkcbYE2uLawogOnOGUtYsRuo9RYxQBLIZVkCzLblGMMGfhgg683smL7SmKNU4Djl0lZk
ObYlosjEafrJuygECD6wZV2woHcRu0dP1uojpUZjUX8+5/ujkiFV/bXWyOcLrWy/jIobgJQDiYzFsEUbkQOxRTD6vxfFbA0ARzAO
l138+4EFePvGM/AsAwMas+XXbNT/VKLNhgFcih4AREBkDL769HN49PBJ1P0QtpLYsLAX33/TVcgI0Yr/RybOVrxq8QJsXrIAsQSL
tYUwurgqtzRM16kjEECLmGdzjOM4qFarHbVQ09pwd9Gjf/3Cvt3//qU9h3t6Cs4nP3Ly1q5e45oSWMj4nRYZ0MgZ0bz3Efc82Q1r
5fLeLtt2MFIuIeNO3yr++YA5iQIQgYKI0dPlZteuKeYfeNwaOXJUDVMmkf4Ut2VetETn/sdtYd+ZgWr16b0DA46lYJLdPVMHW7PZ
TDb2iKceh6kYC7xwVBXH5KG9SwUDwBWMQyMu7jnaDcMEGIMwnF3sPw3/zTY2fyGNPcd3DmZmWFJix5EB3PPsIdT8CIIIoTZ47MgA
vrbrINoTrtO//ShCI4zQCEP4YZTsmDs6j/ReZkOYs40EpPH9dP06PcayLAghZswJ0NpwIe/Sk7sHBv/60w8+Ay7SP/z22evWbYl6
opj400JVhgL+6JPFJw8ciMovvXFp3+Z1/QsNC5aCaLqtwp4vmKOGIIQwNNxd9KzrNy/uRRSEDz6TGUS7GWAAcoE3b68tAxQ9ufvU
6TAa+0Kke/qN6dcfZ1hioRfMWJBxKWEAOJKxYzCPrxzpRdP3QQRYHTQJAUZt+dk681IH4Gy9+ZdKFSUiiOSTOgMnu9ZschM67RLc
jnQfxk7DgUA8d3uaPgFA3FrOcSwaGq43/+gT33p05Kwd/Np7Smvf8vr6+mgYrBLijyKw6gZ9/svegf/9d8WD+V7t/PQ7b7ku4ypp
TOycbjabs7qnK4E57wp849aVSyCN+M9veSeDEoxMFjRNsLh+vb/AySnn8adPnR8arvq2LQmgltd3svAaA+hyIliC5zSkyoiThf7/
7X15lFxXeefvu/e9V2t39Sa1pJa1ekHtRbblDbBpr5CQhF0MkDAzYU3ITAJnMplD5oAxTGZOkpkkk+QkQwwhGwwZBzAMa7ANPRiw
kRch2fIiWfvai3qrrnrLvfebP+571dXVi6qqWy3h1E8uq1Vd7737br37u9/+PX6qDT86kUc+U18kXwKlVEU3bWTBNOIyqz6uemxE
hEhr7Ni0Dq+9cgtyKQeGGa4UuHHTOrzuqq1V0ZD1o1rCqBeNFgdJ0EjTkAS1LcRqQQSWgvDpz/941zN7J8YHXmm6P/ah8euNb91/
AKA12GkH7X/GOfu+T67aTXKCP/yrt159bf+63qliwESgpKvUxVoJKMGKGQGFIAqCCBvWta3ZsDHX/r1d0dixY87k1stVh562sQBc
Bi65RLXfcZPu/Pb3Js+8cHD49O03b914tlziUqlESf+1WV+4lb7RkdbIuhpToWODeVbovgiAQwY/HFqL9mwKt/QVoRZL/K9CdfPP
eqWGxFjWCAEs5DZkBhwh8IbrLsctW/tmGwGlwHSpvCJuPaDxkGDAGk6DIKg7JqK2XFit6pXo/Q98c8++L31z35Hu1e3p+z9+4pZc
O3t6yur9zAB5wPQkhe//5OrHRofK/tve1L/pDXf3909MlWe5rLPZLKampipq3sVoEFwxCUAQoTjtczaF1I4r13QFUyp4en9qOCnH
DFhm9QoQb7mj1AcW5qlnjp9kAKWSDfedr1UXATBMaHM1OlMKusq4uBKoXI4E/vloN54dycKhc0siS9H/Gw0BPuc4DKO3PY/tl/Ri
U08BgDX6rSQaCQkGZuwAQH3VghMspAZU6/1/+rkf7GVdoM98fPjay65SXWrS+v0BQDNYpEGf+ouOpwZ/LEavurrQ8cFffuWN2jC4
qht9YnNwXRelUqn+iVhhrBgBJKG7uVwWN127cQ0Q4quDuePGtyXD7WcAKOBV15R74TjuT58bGj19ZkwZo2ixcF8G4EmDQkpdsKhK
GUcWPnqiHVORxGIbUhLLkDwkjSzkZgyAyfkX2iUJQKQNgkghVLryXrNo1hXYiCEQsPPYqB0giQlIajvaSkmz9f6J0dRsvd+p0fu/
kd3/+58tvFToDrzf+eAdN/V0ZtNBEHFtJ6ok8SepIn0xqgIrWA+AkU6nyXFTuPLy3nXda3LZb/3AGzl9XBZFGmTYBgWhDGy6RHXc
eA237903OrFv/4mRzo52SOnwgpl7DEjBWJ2t/0FYLhAAzYTQEK7umcYvbDmLjGPOSUT1Nv+oRaN1/e0Dbiri+cKfs59N1JGZV0PD
q0gnjRJAdUhwI3Bdt2E7gJSyoj4Azev9v/me266+tn9d7+SUPydatfpaqVQKpVLpX7YKwGB4nosw0rympy1/0zWru0aHdHnfYW8U
KcDERRd0BM71sPuWO/11OuDouYNjJ7J1BVQQejIRnBUyBCYustAI5FyN1285i391xTDWt81firoWjaT/JmjWA9DI+YkIniORch2k
XAdO4m49j5PaTJXgBI26AxMkLcSiSHGhPUNfe2hfrPdn0vd/fOiWXDt7HFpinKP3D5f9t76+f+Mb7pqr9893b5lMBsaYczYXvRBY
+XRgK25h+7Z1q4HIfPOH2RPQVbU646jIO28srQVJ+dyB0ZGSH5nqHgBzQDbTr5DSSMnqMK3zAyK760eGsDU/hnddcRK39k2CCIjM
ua/caPNPe83G2oDVXm+xXgPJOynXQagUDo2MY8+xM3j25AiGpkqV39UeWYm3qHk/aeXVCGk0GhIMzDbqNacGMKdTgn6671RDev+2
bW0dH3jnzTeaGr1/IQghkM1mUS6XqySci0MaWPGCZEkRj+396/oybc6zD35fnvnYe4Xf2WXSHM2oAZddEnVt3iLyT+45M3bs5Pj4
5ZtXdU2XQl6ICAwT2t0QbW6IYZ2GOA8TnFw4VIRCWuPm1cPoz59Bd1s7Ai1BOPfTUJ3L3qhluDoHoJHjFvPLM2zGnzIGj754FI8d
PIEzE0UESoNAyLgSG3tO4rYrNmDb2lW2GEccgWlDf63KoOOoq2bcgAmS+P5GkMxjo8cxE/K5DJ08Neb/wV993+r9H5i4bF69vxv0
4Fet3t+xyvd+49233ZTPynQQ6gWfx9nXYqRSKfi+D9/362pAs1JYcQlAkKByEOGSdR0dO67p7Tx0kIv7j7lnEUcFEgEmBHeuNek3
3e73lqeU/9N9J08s1vHXCg0EE04hTT4UC7sYaSYleKmo3vVf0VXCu/vP4IbuIXieC0MyTu2oD83q/4kHoFExsjYGoBoC1gD44FMv
4AuPPYPDw+MIlY4DfYBSpLD3+BA+M7gbP9x/1C44KeE5An6kMDpdRjEI4QirOjCaiwUArGST2CsaQb3NQ6tBxJzJpPHXX3pq1949
4+MDr9Tn1vtpgn/z37766puv3dQ7NDLBRHX6e2HnpDo46GJRBVa+JiCsyyWfSYnt29b0gEP9yK7sqUT0B6w4Dwm8/tWlPsAVP33u
5JAfqIWt2EQIwwhGRdjUqZFzFBQTAiUQKKr45QlomBQqur4i5FyF128exTu2jaA342Pat4UdGvWVN9L8sxq14byNHDef5yDJ6PvR
gWMYfP4IUq4D15n9OUmEtOvAsC0Kcnh0AsNT0/ji48/iLx7ZhT/97uP484d24W8e/SmeOTEMR8xINo1Y9IEZT0AjCyTxpAD1uwO1
NtyeT9O3Bl/c942HDx7pXpVJ3//x4cX1/qGy/9Zf7N/4S3dt6/dDZkcKakSnT9QOx3FQLpexor7qRXCBahLbRJLrr1rfR95Tz3/5
kezJf/+u8WtyaXZZzyQH9W8Ku7tXy8xP9gydPT08WVzX2573Az2nEAczo1SahuelMbChhO2rfZwpeTg97WK45GHUdzAeuAg1wTCB
iCHJZghaHz5mZQZWRkmANgTDwLbuEu7cMI6+fADFEsVSBCmprvLUM+ejisW6UQJIFkYjuQb1jCfSBi+cHq24LedLFWZmSCJoZjz8
7EEMF0s4OjoBLyaVCfg4MT6FvceH8JYbtuGWLesaNsTWBhE1Eh9R3Tz0XJl+1f7+//nXP9jLup0+8/Ehq/ePzoj+msFOGvSpP671
9xsgjvQLgqCh1G8AyGQycXBQBCkakRvPDy4IAQgiKvsRNl/S1XPNtp7Crj0TE4ePOeNXXhOtqlQI8sFr1uv8z98W9vzDl/TRvS+c
PrlpfdflpXI0y+qaVAU2xiCdyUAIg96cxtp8BDAQGaCkJEbKLkbKDoZLHk5Nezjr21oBobG17JJ0YZs6bHeAUBHaUwq3rZ/Ejb1T
cCUj0AKCGCqaKfvViMia7FLN6vGNqg3JTjzfgkpy/dvSHnSc7bfgmMhWc37mxBCICPmUF2dW2mQMV1oy+fruF3FJZxs6HGmLZDbw
hCXqTaOuQACVluCLzem8/v469P5C97T3Ox98/U09ndl04vJLp9MIgqBCAvUWcnFdF57noVQqoa0t3/B9LjcuiApABJsc1J51rr1y
TTeUin60Z25ykJhJDsLufSfnJAfZz5lKpRcbHWct8YEiBNqa5XKuwZaCj5vXFvELW87iV/rP4D1XncHOrcdxx5rjuHZ1EX35AFnH
wDDgK1tTYFt3Ce/uH8Kt62Ys/FLMJPE0sxs34/6r9uU34wJcNHaAgVdfegl68lmUw6iS7JMsxsTGFUQKfZ1tyKc8UCzBMXPFE5Dk
EZTDCMXA7m66wYXcjCcgQWIHWEx9aNrf/6tz/f1CCCRSQKNEnslkbHBQEKAOG+J5xQVsS8IgAVx/Vd+6v6W9+7/8veyJf/PmyX5X
WlKanRzUUUkO6mjPpKLIVAJXkmSLahauiPUxNFtRPvmlQ0BXOoIbjmNLu4d0RqEUEaZCiTMlD6eKHgpphetXF+FJRqBplt2gmbJf
gF2ISRvyRpE82I1KDoshUQE2r+7Av371NfjKUy/g2NkJKw1Ufc6VEtduWIO33vAKPLr/GL655wDSjjViJtoTM2M6jHBV32ps6ikg
LJfgNfF0SSmbWlSO41Ravc8n7Sx3nH+i0yc9KRqJ6EzC2kvlMjK5jrrv83zgghGAEIL8IMIVW1av2by5vf17PwnqSg4auHnrxiCw
X4bWulIfYDHxtZYQQIRpP4CvCOl8FsoAKYeRdSOszUe4dtU0GIAy1upfTdLNlP2yl5wJ/20mMaS6CEgjNodkN11IpyYCwsjg0t4u
fOjOHXjm+DBeGjqLST8EG4OOtIurN67DFWu64UqJ1165BdowHnvpOKaDyEoXRPBciR0b1+LNO16BfCqFMT9oaidPCG4xz8VC97qQ
O3D+OP9G9H7GfMNxHKdSaqzRlO50OgO/XIrTyC+cFHDBCCBRA7o6Mqnt/au6Dh08eujp/anhrVeqjlnJQV02Oejbj6RPPfXMiZOv
uXHLRnu83f2TUMtGd4wwCJBJpyDjpBpmIEp6eAMAzXgAZsZMld3JqzPvvxrNuv+AGUt+o6gnN58IiJRG2nXxqkvX4+YtfTAAfL8M
FYbo6OhAqDQireFIiTdedzlu2LQWR0YmMFb2kfNcXNLVjo3dBThSIDImtqQ3Lqkk95hkEzZyjsTCXn3Mcur9tdeLw9sxOTlZ8ezU
O14hBDJxcNCFjAm4IDaABMxAFPjYtqVzDUjjq4PZRZODdj97enRssqQ816EoTrBoVJyuLt1dSxz1uAmTNNJmjHHJQ9KMH38pBADM
rQVYCyLb168cKVsUNCbFUNkkoeQzSfbg+q52vOaKDXjjtVfg7v7NuKy3286t5ngeGzOOJmNtpjhIcmyyAKvdgeczzh+wpFOdV9DI
eFMpuwEZYzDHtbVCuGAEQESIVEiTxRJ2XLNp3ao1mXMkB1H7nudGJg4dGxtJp10Ui9N8rvZeC6FcLsPzvIYXVKLDN2P8S6r/Npr+
u1QDYCPpwwRUAoBmrj+XPAhWYkhKg5UjhVCpyueBxtN7Z67XvCGw2h0IWNG/0Hb+4vwTpFIphGHYYD6CJcqZsuAXRgq4YATAzChN
T4NI8oa+nvwNV6/qGh0yiyQHldZxyNHTz544oVUEFUUNh1QmVXiVUnW7bmqPTfLJGz222fBfoLkqwOcb1aXBEq/BcqFZAqi2AzSb
399/ZVvHB991S91x/tUBPr7vNzJaG4bdYGr3cuMCEIC1piRFEtKZLFIpie3b1taRHOTJ3ftOjQyNjJlcNkvN7IhJ5d5mmmQmnWWa
+cIS63Sz+n8zIcBA4+nDy4Xkms3aAZoJCQYQlwtXcB1Bow3n94feb/zyTTd1tKfSQajm5PcvhnQ6jTAML/oagLVY8SeDSCCKFMrl
MrLZLKQQUMpge//6vkybk37w++kzY6eELzwQc01y0FbK79pzZuzk6anxjo48tKm/bE2yCyeNIRobsz22nkiz+dBs9Z8EzYYAAzME
sNK7TKJyNBoODDQXEgzMuAOJiA1rfPoLj+16Zu9Y3Xr/b73ntqu396/pHRmdrEv0r75uUnH4Ykz5XQwrTgAMxvR0EZ7nIZ1OgwhU
9iNcsq5w7uSgAb83mFL+/qMTJxxHsjG2F2v1azH4vl9x3TS6u4Rh2HD/PmDGFddM+C9w/msAXGxYyBC4UOrx3OPB3Z05+sq3n9n3
5W/uO9K9OnduvX+o7L/59f0b33D3lf1+wKy1omZsF0l0YDORjBcKK0cAPBO2q2qaZzaaHLT7uVNDQgjKpj0hJcFxhH3ZjEE2Jn7F
P2vDHEaKy2WfXdeb+X38sliYSJh5yeJ/s0E8zYYAJ8c2Y3hcKhKDZTMFPoC5IcHMDEEERwrI2Lsw3yxqbbgtn6bnD42d+fT/3rVX
63b6zMeG6qrr9+vvuuVGrTUc16VaT0K995xIh+WqfgALjfViwcoRQCxGT09PY051X7Khpddd1ddHHrlffiR7cnqEIunGakBNctCe
54bHB39y4OjQaHHKD1Q4XQrC6VIQlvwwSqdcymU9ymY8yqZdasunqKsjS2kP1N2Zo9U97ZTLepTPJa8UpVIuOQsQCTM4DCNWSrPj
uKy0YR2/aonEVIiEZ70q0WkNkke19CClbOpBMhfwATR1xCDMh4QsE2t+ynUQRAqjxRKKQYiUIy0RVF+r4u8v+n/0mR/8ZOpsKvxP
75nY+qZfLJ+zrt9//OAdN/V05dJ+ELHbpFsvHjny2SygVYW0Uq5TIa2LEStXFpwIge/Dc1zk4hJJSVsJRxD5vsJlG7p7rulfNDko
d/ctfvc/fiN36iP3fufRzq60t7or7WptJ9eRgq7Y2l2QsfVGacPretvza1e3ZyYni3AciUw6Izas7+iUQggGgw2btnw6W2hLp6u6
EFF7Pu0mRqAp5aOzI4fOjjYwGySWSaUZ1ZFDWhsoPbtDrlKatdJIZ1MQbKUZ+zDMfGo+Xki8cUabePeT8aXqJBECwAwBQApRmet6
QTV/GgWRLTkORuPXJoJbaf3F+OHBo/jRgROYKPlIuw6u3dCLWy/fgPZ0Ks43IEjr76dPfz7R+71F9f73fnLVbikn+CPvufPqHVf2
9Z4dL7Hr2B4U6VQK09PT4Nh+cs61G0urjiNwajzAD184hDFfwRESm1YVcNPmdejIpu3zUpFsqTLLFxIrKhuyEEDKhW80jJktGprI
cD6fcq5+xerun+4eHfnRnsyZK6+PVlUnBzkp0DteN71h8Cfp0TXrvPTJUzrY93ypiJjdweBnn508O/uqBoAGIOOfGUg5LtkwdrA2
3NOdTi1GJKWyzxvWdeb71nZlkl1JCCE2rO/slIJEvOubXM7LtuVTaaPtqIUURI5xlWMgsg4UMYQgyBpxXusZnZEI0JphNINA8E2E
iBi+1jwnVbfm39Uia2K4LKuIHDZgHc0QTx3PHBHBNwq+UUiZxqrtJMeHYIShD0o1FqtBBgiYERmFJ188gq88+TyILJFNlH187ekJ
jE6X8ZYbtwEc+/sLaXrwO8/WFef/3k+ueuzscNl/0y+9YtNdd1zWf3psiolAUfw9sCAEbDDpl+tyF3OcCPXS6TF84cd7MTRVsl4s
Bp46egrPnxrBO265CvmUa6spkV38zBpOE3O7nFgRAmAwJIARDrFr8gyygQ/DNQRgGNnIQ3ZTeh1J2v9P38vMSg5yJAhTwBtfU770
7q+d2AAHNDEu/NEJWRKCBQBoTWbfIXcsUsIA9gs/dlyWDx5zi67LxCAoRfzk885EpGIelsDQsI4WJxICcAyWSKreS8lZRNLdmU51
dadc1gYGtsX02r5sgQjkuS5UxNy5KpsvdGcyWhuAASEhulbnO0mSsOdhk8652XTeTcOAp4pTkEJSN5Xd6qIFQsbluDCzqRhdFdVI
hDCIMD4xgXaersQfaFVtSrOq1xwdgazElpSwKqjpOdv4uTiEiFAsFgEC8tFUwyKwMQZTU1PY/dJZOELAdQRMvIFKIbD3xBB61ueQ
TjmcSjt0/PGJM3/ztz+K/f1nFo3z/8GPndGt/amO61+/8cYfj5xAFGkSYiYM3Lqpy9ATCm1tbXWNXQjC43uOY2SqhJznVMZKBLxw
chRffe4FXLGlB0kiG0AwrJDx2nAZG7gN1ZRaPixGAMs+HsWMslYQRs0hADYgVQ7Q1de2Zv3GTPvgLj129JgzufUy1aFLVg0A7ITm
29kDA/k27fZt1m0z3TmA7TeEvbOeTg1AzfweBihNUsQmTmeXdRCJa3DshGuJxAMxABVhHiLhaP+L5SLkDJG8+Gz5bOXC8ZszP1tQ
ilwh7P6tNXNHp5vq6HRdrW39PelI6tvQVhCCKF7o3NGdyRe6MxnrL7cSSXdvrpMEiXg6jHA4yxSl4QRMQoHAlMl5rr0Sx7YFUSGS
ZHxGW/eLMQRjAC0ZukplYzCMmq3I1BKJlSBs5KTwIjCsRDOfzDvfG8xARAbdXSmMTwZ24cSCk1IG63rbwBIIydDE2LT/1c/v/snZ
4STOfx69vxv04IOZ/b//2cJL3at87+fesf0mJ++kp6YDFpJoFreDoARQLJVBqSRidOHlwAxIJuTynq2vqK3rMyHllCuRyjgoKWXn
sYoAaMUkAJr3BuYlAKMVCZs1u7xDQBxqOo/uQwIwynBbIZXafHmh69jBkUN7D3ojl25XHVwEQ8wcwFHl7zncXPtGwsLVyGZ5lj9u
eYlElIRAhUieOeSOaYWYSIBjJ9zyS8fcousaMgC0Evzk83IiUsIWLpPA8AiiQwdUkWIiYVZ85PnReVSb2TfrZOAKAgECRhsudDip
QqfrMtsFLwXR2g1tBYqT0LU23NmTzbd3ZTJG2xshQaK7N9cphRBBGMD3A8O9XjaTddOGE+01JhJhh8BIJBJRGRMRQUiDUtkgnXUR
k5stEjLDGtB6jl5jxXUiEAusXZVHJpPB0ePjCAIFxxFY09uGjX0dJAWxIwQ9+n8P7Dr4fDB+2yuxqN7/q59avTvlTPNdb+2/esNl
nb3TU+GC/v6U58GXDqIwhJvNLmoHSBb0lo1d0Nrg+KlJKGVJPpNxcemmLvSuysMYrsr/b96+0gyY5l/r871JZS2iNuYJCNE+x2J1
HsEMSEegb2tnr+OcOvyHf194ceBGf11Xj8mqSWtCqHwW517s8b/nBLJzDelebEQyPi78szGR2F0E5plD3phSsFUNYiI5OItIwE8+
701Eka1zRlJieATRwZhI7MnBB54bqSGSYcxLJACBYiLpci2RaIYBLJFc0laQkirG1s6ebL7Qlc4kdhQphMh3uZ1hFIrSmLWRpHNe
NpN1qogEs4gEsKK0kHHUo0gjiiJcvqYTGzd0IIoMHElwHYkw1MjkXHrikSP7dn3vxJHCqmz6s+fQ+8eHQ//W1/Vt2v7K9f2l4sIV
phPYqMKoLhXAumqBKy5dhfXrCij7Ntgtl3HQ09Mxy86zsiBiZmWUmgAA9PfPuplaAmDgXjH6wn1ThR13v0AkLmHWvFKZSoKIAl/x
pdf0br78mlMHf/z49Oj77l3148/+3vCrOjtNBhozCq8AUBtXo2E3xqrFheo+HWSlh2rP2MVKJOvnEEnUHJGMi5KQSyESgeFhjg6+
GM0ikoN1EokkQQwDo1E3kbR3pTPGACqKoHQk+jaqTkdaucpoNqm0kyl0Z9IH942MPPzgi88EKkdf/Ni59f7L+t2OgTdcdqN19iz+
UDdT8IPjycnnPLS3pRCGLiYnpxCG0YUK5GIiImYz6cnxFwEA9923KAFUHQlvxR0UBGhlkM173q2/uHnH0f27Hv7Kw9nTh0+tffiG
7X47h4AUQKQE93Rq78rLggKUXZzaCN62MSxk88aDtos8m2F3zSqdJ2MVUDbgfBt7lIotLi0iWQGJxJZ+IklNEgnByRy1EgliG0lX
yuvscrygFOrRYSf8nfeNz+/vr9H7X/uO7TflC6l0eTqqq55/UvUpCQKrF8YwtGYI4UIImySUz+cvWCwAg2RUdudloDkEMDDwfTE4
CANgN4hew2ig+PkyQAiicjHgQo9c/bYPXXfbo18//NTTeyfHnt7tjsz+pASQqXmLHDixqYjB+Sw7G9dz2q4eJq0Fb78ibGtvNw6M
1b/nJ5KgkM1zi0hiXBxEkkgkhOFhEx04EE0jkubWm/2uj//GxI5F9X6vSu+fDK3Rr04kQUGNhwbbVyaTRrFYrFR0WlEwMwlJxHr/
1lWpyeNgqjUGLigBEItT53+E81yXCH7gk4oMX3HNmvXrN3etOv7S+MnSpF8SUghmZiEIQVlFZ05MjUsiMrBlq8+cLBX96Si0xjOD
IGD9wv6wKJK+HaTx/PNiHJBVkzA/kZBHgm0IAefzTRCJBm/bFLWIpArLSiSTomw0uG+1bsvl2OOyNSTX6v0To6F/8x29m66+ZV1/
uRg1tPiT8F7f9xGGYVOVp6qThC5ARyCOkx+GBwcHFfCJKmuLxRwCGFy9mgFAE/9UGgMiFkDdc7ZkaK0RBAHa2trILyn2PJl6xXW9
mynR/QH7kJq5ATTl6UgbAz09XQSYKZ3ORcUJvwhrcmUBorGR0kRQjgIQCSmJ5yOS0yeLxdJUGDquJJu/oJogEgIkZiSSZomkpdrM
TySObgPs+JPFD8zo/fcl/v5tsmPHnetuVEqD0EB+bwwhREUNaCYTNEkSKpfLcfLbyq0lBsXtsbAXmCXdVzBXAkishJoPM5nA8unK
IKkTkJRZYmbSmlEqhvPSZu1cup6Uho2kskE+n0cqnXLbu9IzNcMYWLelY1WFTOYhEiEII0PjOoqUbmtrBxFTFJpoejKoj0gEkTEM
pRXGhoJiUNYhCSyBSDBbtWkRySwiIYpzRQAoDeN0QTz4YGb/Hyb+/nduvylfoHS5FHAul204yw9ApY5/M6nN1VLEyvcFZLIzJV5Y
6BNzCSC2EupU8bBQbcMkxHq2aVnnVYFJquZGUYT29vaq92FXTx1gBkrTPgCClA6iUM3JhJlv6mfOTmA2MKxleyEnU2kHbBipDLmF
7kxdRJIUDi2VSvCcrGaGjvXBuolk+MTUuGZNSSflM8dnVJvGiCQ7+44bJhJwTwd7V15+8RIJs33MjQG7XRDV/v4739p/9cbLu3qH
To0xQzW19SbegHK5jDAMG64kBdhnO+khkMlkzn3AMoEIwhijDfTTADB4++0Gg4OzPjOfDYCBnfL4Yw+UN99w9xNEYv1KuQKTWn3N
lM0CbPhoGNpJpiQ6o2bYi92FXbzKBmwIB1rZcF3WzCqsiVyc9/hYipn2oTUjlXckCJU0vnqJxBjG5OQkpJTI53MoFUOtNTdAJILL
00F08uj4uBe72anGRlI/kRCWLpGAezr5/EkkESBd0KljsvieT65+bGI09F99z4y/30u51OwOjnjuks5DjZaDB2ZLATOdhBo+TcOX
JZLEbE6XSmo/gDkuQGABI+DAwBANDgIEMQiiN51vT0BSb0/HdQKaTSFNmoQ0aqyphnX5OJBJN2KK/6M5kumCmClpPROfT6ifSACg
XLIVjwNfwXGldFP1EwkJ2yx1fKwD7YV2ONIBwChPK621qYtIhBRCG81TE6Vo+qwaJwIZYI6xtT4iSRhuCUSiAG3mqjZKC3Pl1qBr
0hfBh/9bz55n95vJzVvThYE3XHYjx3X9kg0lKejabKmxIAiatuYnnYR8349tCed5Q2U2JIVkrXcN7xssAjsl8MCc4gzzEkAiKkTa
POqSNkQsl2PANpV2vvcZpVLJlklusvAlM1fYtZmS1IBduFEUIZ9vrmdbdcnxpFx5jY57TiKZKSAKOHGnXmZGEjJeD5EQ2dRrFTF0
xNCRjZ12XCHdlKiLSCyh+iiXymhrm62S1U0kvgq0VkIbzYKdRb025yaShETmsZE4cMGCgYA3b80V3vy+7bdm27x0UFYsBJEQEo7j
IIqipio6L4c1P+khEASBlSRSaRgDcPxnuVExADL9P2BmU6/F/G7A++4zACg15exVBX1ASnm5sdkgS7IDeG4WtY98UiUomaBmd/+k
Imuzu39igxBCNFVqPIFSqmI5bvYc87UBa4RIiAgkqKKSJGiESOychgj8CClvthWuXiIRwkplvu+jUOiwKlXl/PUTSXGqHGitRC6X
neu1kYTTx4pTRrG5bPv6tdfeuv6qXPvM4q+MOSaAZr+TpBr0Us6RPFtBECCVSoPBcGUKjmj+eVt4vJBGq9CAvgUAg4OD8+6+C8YB
DAwMyMHBbwebd9zzNQj526yNoSYNgYIElI6wae01SLkZmKrUq7nNPZvb/RPRqtlzALOr/tZ7jlmln3im+m+zUgjQXBuwWjDP31qr
XiKxvQQSIpn9mXqJJLGplMsRXBGAarxw9RBJ39bOVWEYYnq6iI6ODgBUQySE0nSoACDfnnLCQCGsWfzAjAi/lCrJSWhwUmatWSlg
cnLSFpk1Idav3oZcpgPloAhBc9z0zYFZC8eRRqunjzz50AvAvQK4b14CWHAmkngAw/wl1trYeIBGxjBLKEWkAqzq3ICNa65GEJYg
hFPZuZeityf2g6VKEI1W/U0WSBgq+EHSVRdLqv6bYDmKgCbnOF9+5yTSDfHuTYJmvUT8cl3HJvaBSQhB1YjrE1QKoKjIcFCKZl7l
iEtTAQdlzaVixJNjJS5PRxwGqvIKyhG7nnRcTzqlYshaMahm8SfVggE0XOuv9hyO4zRZLswiKUrrl8uQ0kH/5ttgjJ6jCi5FIrDi
vwCDvgSABwa+v+DaXfhJfeABDYBy/smnytl1B4WQl9arBohEfK16jwhgY/Dam9+PM2cPYao0ipSXQxiEyOay8W7XyG3OIAhCuK4H
IZqzHyTiv5QyZnZgMZuHIKAcKBw8fBajY2UYNii0ZXDJuhwcQVVx4808aFYqsrpqc4uXQFXSQ7MEUJ2u2vw4Kj/R/Oc5l0QCAK4U
cBxLiHMkPAI4rg4vFinkT2SlAFvRqcn7idUAq7LGekojxwMQJJFOZ3Di9CG85Ybfwta+61DyJyHEbMK39p+mhmnFf6UVhearADB4
+6DBPPo/cK6KQAMDct/gYLh5R9/nIeS99agBQggUSyWcHRtHV0cButKtlaB0iHymC2+746P49uN/iX0v7bI6kOtAa9Xw90IgBGGE
MPRRKBRgjGrKoGIUUC5bI6Thc7SzYgCC8OJLQzh45Cxc19bqG58o4+zYJLZf2QMiNH0/2mhobY2AhlWTKhFBqQhCiqbPYceioI2C
qY3EaWAcDAPDCkpFcahuE2NhywuhCuByc7YVAkFIgXK5hIxON8UBrAnSEVAqQhCU4aUa8ShYQo7CIqRw8Ybb/x1edfVb4YfTNYvf
lo07fWYESjXWF8Eezlo4rjQ6+sGhPQ8fAO4VsU1vXixOADFzKKi/dzT9JyGQioMy5h1VIiaNjU9g9zPPof+KrSjFHXwBgEggUj5W
d23G2+/6GB5f/Q0cObMHxfIwKoHcDYCIoMIpFNp7kM827z6MoghpT6O9rR1CynOOQwhCNl1CV8EWgmS2h6Q8QluuE9l0Dg30LJk1
ljAKkUkDuUy71ZmblIpC1yCdTiPlNa9aEXsQ8JDx2pobBAAQoEOC56aQ9ppX0dg40Eoh7bU1/Jwk53BlBjASnpNt2khLRIC2yybj
1ZnhR7EnwUlh/apt6N98Gy5dfx3KwTRQs5yS0z3+1E+beoYqRlwWnwFgBga+79SG/9YMbXHs3LlTPvDAA3rzDfd8QTjuO3UUKVqg
ughgJYDJqSJ+/q7X4DN/8l9xdmLSVrStHiQbCCGRSWXhhz5K/mRzuipXGbuWoOrOWNqp9vuY95rJF6rU7DJZQhCkXFrA5KyxLPE8
NhRqSRNTMeZd+LEsw3ddOcdSxxJXLWogtYCZ4UgXuUwnjNEI5uz89jNCCIRhhF961/txZnikMY8Uw5AUxNocMiPhlUeOfD+IJ2vB
E5zTWvVA/Ldh8VdkzDuJeNFvwBiDtnwOjzz6GB75wWO447abMTY+OcswRiTAbFAsTUIIgWy6vXnjZ+IeXgqS22lQoZvzDHFTm9PS
x3K+znMxjSU5z8UwliafF2ZGOZiytgAx18irlMaqnjz++59/DkeOn0ChrS0ue14fGDBCSAdG/92RI4M+Bm53MIhF9bc6Kcy6ETbf
cM/3hHRuNyrSIFrQTC2EQLnsY+MlfXjgc3+GjvY2FKdLi1jHl2LxtFjKHtXMORZc6EsTRpblfpbrPC/XsVzY+5l7lJUmNXq6C/jR
T3bj3b/+HyCEaNSlzbHhd8zn8IpTTw6O1gx3XtTnr9q5j/AAwOBPMJuHz3XnxhhksxkcPHIU7/3Nj+J//Y9Pom9tLyYmi7bdEy1/
KcTlCKNYllAMvojGskznebmN5cLez8xRyeJ2XQddHXk8+vjT+PXf/jiYbelz01jtASMcV3IU/tGpJwdHsHOnjD15i6L+dRifcPOO
e/5OuO67z2ULAGyX1+L0NHpX9eCjH/41vO7O25DLZmB7ry9/+GMLLfxswOoySUDS2bFx/M0Xv4y//NwXwIbheW5jDUaZDUmH2OgD
mVLHVfv29SvgPkYdHFV/xEp/PwNMCj9/n6PVG4VAbjGPAGCDUfLZLEbPjuPDv/tfsO2KS/HKG6/Fju1Xoy2fi9Nn6x5BCy28LGAN
ghKnh4bx+FN78Niup3H42Ankc1lITzbTXZiJSDDjP+/b90BoN+uFLf/VaGz5JVLADXf/rnBSv6ej8JxSABC7lOLkEj8I4DgOKp1Y
WgTQwr80WNcKtLap55lMGumU15xkHPv9tY6+e/iJh167UNbfQmh0+RF27hT9z0KWM+OPCSmvM1otahCshhAUewBa4n8LLSQlK2x3
p6bWBBPBMKgUKVx//OnvvIR7P0GLBf7UotGgdUZ/P+974L5w4w13vZdY7Irvoq693AY2NN4vvoUWWpgHDE2O53AYfvT40989gJ1v
l7iv/t0faFYAj1WBjdff/WHH8/7YRJFCHapACy20sDxgZi1dT+oo+tLhJ7/7toGBAcdW/m0MTWvgyQU37bjnn6TrvrUer0ALLbSw
DGA2JCUx8yHtuzcc3fv18XNF/C2EpuNWBwcHNXCvMKH3fqPUIelIB8wt+b6FFs4vKvU52fC7ju79xhh2vr3pQgJLCVxn3Asc3fuN
MdLm7WxwloSgBet+tdBCC0sFA9BCSmGU/uDhJ7/7eL0BPwth6U64xB5w3V2vlK7zQ447Ly7LuVtooYVqRNL13CgKPnLkiYf+BAMD
DprQ+6ux9Fr/DzygBwYGnCNPP/xjo/QHhXQE5mte30ILLTQPhpKO5+owvP/IEw/9yYBd/EtWuZel2cfg4KDCwIBz+KmH7tdR9AEh
HQnAtNSBFlpYFkTS9RytwvsPPfndD+Dee4W1wS19k11WMb3iGbj+7vdL1/0rNhpsuzGscFvUFlp4WYABNtJNSR2F9x964rsfiFXu
ZZOwl3Vh1kgCPwdgTEhHMC+ek9xCCy3UgFmDiEg40kTRRw49YXf+5Vz8wPky1MXGic3X3nUjefKrRHKtUaoVLNRCC3WAGUpI4YBJ
Ga0+dPiph+5f7p0/wfkRzWNJ4NDuh3cpXd5htP6OdF0HLbtACy0sBmaGkq7rMGO/Mvr2w089dP/AwIATu/qW3bB+fl11VT7KLTe8
9l4I8QmAYbRpRQ220EIVmFmTEFJIB0ap/xMU9YdOPv/w6FL9/OfCSvjqBXAvgPvMpuvvfp1w5J8KIS/XKkr0nKV1wGihhZ9lWImY
heNKZjNhmD92eNc//xkAnO/FD6xgsE7iIdiy4+4CpPwUA78mSLhGRVYlaHkKWviXBWaGFlI6RARjzLcA9eFDux5+Ma7BWVdFn6Vi
ZaP1qhht4/V33yKl/CQJuse20VY67gzTIoIWXs4wzDBCkEPCgWH9DBnzewef+O4XAazIrl+NCxGuS9i5U1RsAzvufidL+buCxFVg
hjGamdmQJYJWOHELLwdwYvwmKaUQElrrIYb5s+z0iT/Yt29fiBmD/IoayS/gArtXAPcBgOnv7/fK2fW/AqL3EuFVJCSMUgAby4Qt
MmjhZw8MZsMgJoIjpLV5szHPM/CPENFfHnr8kTMAVnzXr8aFX1Q1N795x2vvIYF3M+ONQsp2ADBGx/8jBrGY6UvbQgsXFQyYOVn0
JCRICBilFRG+R8T/QGfFPx448G3bXvg8+fYbwcWyiBK1oDIZl970c+uNMfcw4U1gvl1Ipx2wRlM2BmDWDGIC23uYbTu4WO6rhZcf
7GKNRfrKM2ibohMJuz/Z5jniccH8FRLimwd+8u19lTNcBAs/wcW3UHbutG7BKqmgQgbAawDcBPAVQsb9k9kaSzkupcy2U6e5CO+s
hZ9lxE0SKWmUSKJS7Zo5ef74KANPEOEHAuKfZy36eTa5iwEX8zIRGBgQuP12M6vK6c6d8rKj05drY14BNtcw8TVg6gG4H4AEc7v1
qV40c9zCywC2Q7EGsxmzrb5xgIjHWMhdgnGAmZ7tYufZJ5/8eqn6MAwMSAzeboD6K/WuJC5mAqiGJYPVq3khY8mWHXcXVJgS5ARr
HNdbo7SPxoset9DCfFBwpANjdNFEaj+35enoo98Ym/ejO3fKgaEhGryIF301flYIoBoE3EvYuY8GhoZocPVqxgP9/LMw2S28rEDY
uVMMDA3RIIB4c7qoxPt68LNIAAshvhdLDhd2KC28bGEXOfAzttBbaKGFFlpooYUWWmihhRYA/H/5giWgC/TmVQAAAABJRU5ErkJg
gg==
'@

$EngineBase64 = @'
IiIiUGFyY2VsIE92ZXJsYXkgZW5naW5lOiBkcmF3cyBhIHBhcmNlbCBib3VuZGFyeSBvbnRvIGRyb25lIHBob3RvcyAoREpJIERO
RyBvciBKUEcpIGFuZCB2aWRlb3MgKE1QNC9NT1YpLgoKTm92YWsgR2Vvc3BhdGlhbCBTb2x1dGlvbnMoVE0pLCBhIEJVQ0syTklO
RVRZIExMQyBjb21wYW55CgpSdW5zIG9uIHRoZSBQeXRob24gdGhhdCBjb21lcyB3aXRoIFFHSVMgKEdEQUwsIE9HUiwgbnVtcHkp
LiBETkdzIGFyZSByZWFkIHdpdGggcmF3cHkgKExpYlJhdykuCgogIHB5dGhvbiBwYXJjZWxfb3ZlcmxheS5weSBwcmVwYXJlIC0t
cGhvdG9zIDxmb2xkZXI+IC0tYm91bmRhcnkgPGZpbGU+IC0td29yayA8Zm9sZGVyPiBbLS1qb2IgPGZvbGRlcj5dCiAgICAgICAg
ICAgICAgICAgICAgICAgICAgICAgICAgICAgWy0tdmlkZW9zIDxmb2xkZXI+XSBbLS1uby12aWRlb3NdIFstLWVhY2gtcGFyY2Vs
XSBbLS1uby0zZGVwXQogIHB5dGhvbiBwYXJjZWxfb3ZlcmxheS5weSByZW5kZXIgIC0td29yayA8Zm9sZGVyPiBbLS1vdXQgPGZv
bGRlcj5dIFstLXdpZHRoIFBYXSBbLS1jb2xvciBSUkdHQkJdCgpwcmVwYXJlOiByZWFkcyBlYWNoIHBob3RvJ3MgcG9zaXRpb24s
IGNhbWVyYSBhbmdsZXMgYW5kIGxlbnMsIHdvcmtzIG91dCB3aGVyZSBldmVyeSBwb2ludCBvZiB0aGUgYm91bmRhcnkKICAgICAg
ICAgc2l0cyByZWxhdGl2ZSB0byB0aGUgY2FtZXJhICh3aXRoIGdyb3VuZCBoZWlnaHRzKSwgYW5kIHdyaXRlcyBhIHNtYWxsIHBy
ZXZpZXcgb2YgZWFjaCBwaG90by4KcmVuZGVyOiAgcmVhZHMgdGhlIG51ZGdlcyBzYXZlZCBieSB0aGUgY2hlY2sgd2luZG93IChv
ZmZzZXRzLmpzb24pLCBkZWNvZGVzIGVhY2ggcGhvdG8gYXQgZnVsbCBzaXplLAogICAgICAgICBkcmF3cyB0aGUgYm91bmRhcnkg
YW5kIHNhdmVzIGEgMTYtYml0IFRJRkYgd2l0aCB0aGUgcGhvdG8ncyBtZXRhZGF0YS4gVmlkZW9zOiBkcmF3cyB0aGUgYm91bmRh
cnkgb24KICAgICAgICAgZXZlcnkgZnJhbWUgZnJvbSB0aGUgY2xpcCdzIG93biBmbGlnaHQgZGF0YSBhbmQgcmUtZW5jb2RlcyBp
dCB3aXRoIGZmbXBlZyAoc2FtZSBzaXplIGFuZCBmcmFtZSByYXRlKS4KTGluZXMgc3RhcnRpbmcgU1RFUCAvIENIRUNLOiAvIFNU
T1BQRUQgLyBEb25lOiAvIE9VVFBVVDogYXJlIHJlYWQgYnkgdGhlIFBvd2VyU2hlbGwgbGF1bmNoZXIuCiIiIgpfX3ZlcnNpb25f
XyA9ICIxLjEuNSIKCmltcG9ydCBqc29uCmltcG9ydCBtYXRoCmltcG9ydCBvcwppbXBvcnQgcmUKaW1wb3J0IHN0cnVjdAppbXBv
cnQgc3lzCmltcG9ydCB0aW1lCmltcG9ydCB1cmxsaWIucmVxdWVzdAoKaW1wb3J0IG51bXB5IGFzIG5wCgp0cnk6CiAgICBmcm9t
IG9zZ2VvIGltcG9ydCBnZGFsLCBvZ3IsIG9zcgogICAgZ2RhbC5Vc2VFeGNlcHRpb25zKCkKICAgIG9nci5Vc2VFeGNlcHRpb25z
KCkKICAgIG9zci5Vc2VFeGNlcHRpb25zKCkKICAgIGdkYWwuUHVzaEVycm9ySGFuZGxlcigiQ1BMUXVpZXRFcnJvckhhbmRsZXIi
KQpleGNlcHQgRXhjZXB0aW9uOiAgIyBwcmFnbWE6IG5vIGNvdmVyCiAgICBwcmludCgiU1RPUFBFRDogR0RBTCBpc24ndCBhdmFp
bGFibGUuIFJ1biB0aGlzIHdpdGggdGhlIFB5dGhvbiB0aGF0IGNvbWVzIHdpdGggUUdJUy4iKQogICAgc3lzLmV4aXQoMikKCkhF
UkUgPSBvcy5wYXRoLmRpcm5hbWUob3MucGF0aC5hYnNwYXRoKF9fZmlsZV9fKSkKUFlMSUIgPSBvcy5wYXRoLmpvaW4oSEVSRSwg
InB5bGliIikKaWYgb3MucGF0aC5pc2RpcihQWUxJQikgYW5kIFBZTElCIG5vdCBpbiBzeXMucGF0aDoKICAgIHN5cy5wYXRoLmlu
c2VydCgwLCBQWUxJQikKClBIT1RPX0VYVCA9ICgiLmRuZyIsICIuanBnIiwgIi5qcGVnIiwgIi50aWYiLCAiLnRpZmYiKQpORUFS
ID0gMC41ICAgICAgICAgICMgbWV0cmVzOiBwb2ludHMgY2xvc2VyIHRoYW4gdGhpcyBpbiBmcm9udCBvZiB0aGUgbGVucyBhcmUg
Y3V0ClNURVBfTSA9IDIuMCAgICAgICAgIyBtZXRyZXMgYmV0d2VlbiBib3VuZGFyeSBwb2ludHMKTk9STV9TVEVQID0gMC4wMDQg
ICAjIGRlbnNpZnkgcHJvamVjdGVkIGxpbmVzIGV2ZXJ5IHRoaXMgbXVjaCAobm9ybWFsaXNlZCB1bml0cywgfjE1IHB4KQoKCmRl
ZiBzYXkoKmEpOgogICAgcHJpbnQoKmEsIGZsdXNoPVRydWUpCgoKZGVmIHN0ZXAocyk6CiAgICBzYXkoIlNURVAgIiArIHMpCgoK
ZGVmIGNoZWNrKHMpOgogICAgc2F5KCJDSEVDSzogIiArIHMpCgoKY2xhc3MgU3RvcChFeGNlcHRpb24pOgogICAgcGFzcwoKCiMg
PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0gVElG
RiAvIERORyB0YWdzClRZUEVTID0gezE6ICgiQiIsIDEpLCAyOiAoInMiLCAxKSwgMzogKCJIIiwgMiksIDQ6ICgiSSIsIDQpLCA1
OiAoIklJIiwgOCksIDY6ICgiYiIsIDEpLCA3OiAoIkIiLCAxKSwKICAgICAgICAgODogKCJoIiwgMiksIDk6ICgiaSIsIDQpLCAx
MDogKCJpaSIsIDgpLCAxMTogKCJmIiwgNCksIDEyOiAoImQiLCA4KSwgMTM6ICgiSSIsIDQpfQoKCmRlZiByZWFkX3RpZmZfdGFn
cyhwYXRoKToKICAgICIiIlJldHVybnMgeydpZmQwJzogey4uLn0sICdzdWJzJzogW3suLi59XSwgJ2V4aWYnOiB7Li4ufSwgJ2dw
cyc6IHsuLi59fSBmcm9tIGEgVElGRi9ETkcuIFNtYWxsIHZhbHVlcyBvbmx5LiIiIgogICAgb3V0ID0geyJpZmQwIjoge30sICJz
dWJzIjogW10sICJleGlmIjoge30sICJncHMiOiB7fX0KICAgIHdpdGggb3BlbihwYXRoLCAicmIiKSBhcyBmOgogICAgICAgIGhl
YWQgPSBmLnJlYWQoOCkKICAgICAgICBpZiBoZWFkWzoyXSA9PSBiIklJIjoKICAgICAgICAgICAgZSA9ICI8IgogICAgICAgIGVs
aWYgaGVhZFs6Ml0gPT0gYiJNTSI6CiAgICAgICAgICAgIGUgPSAiPiIKICAgICAgICBlbHNlOgogICAgICAgICAgICByZXR1cm4g
Tm9uZQogICAgICAgIGlmIHN0cnVjdC51bnBhY2soZSArICJIIiwgaGVhZFsyOjRdKVswXSAhPSA0MjoKICAgICAgICAgICAgcmV0
dXJuIE5vbmUKICAgICAgICBmaXJzdCA9IHN0cnVjdC51bnBhY2soZSArICJJIiwgaGVhZFs0OjhdKVswXQoKICAgICAgICBkZWYg
cmVhZF9pZmQob2ZmKToKICAgICAgICAgICAgdGFncyA9IHt9CiAgICAgICAgICAgIGYuc2VlayhvZmYpCiAgICAgICAgICAgIG4g
PSBzdHJ1Y3QudW5wYWNrKGUgKyAiSCIsIGYucmVhZCgyKSlbMF0KICAgICAgICAgICAgaWYgbiA+IDIwMDA6CiAgICAgICAgICAg
ICAgICByZXR1cm4gdGFncwogICAgICAgICAgICBlbnRzID0gZi5yZWFkKDEyICogbikKICAgICAgICAgICAgZm9yIGkgaW4gcmFu
Z2Uobik6CiAgICAgICAgICAgICAgICB0YWcsIHR5cCwgY250ID0gc3RydWN0LnVucGFjayhlICsgIkhISSIsIGVudHNbMTIgKiBp
OjEyICogaSArIDhdKQogICAgICAgICAgICAgICAgaWYgdHlwIG5vdCBpbiBUWVBFUzoKICAgICAgICAgICAgICAgICAgICBjb250
aW51ZQogICAgICAgICAgICAgICAgZm10LCBzaXplID0gVFlQRVNbdHlwXQogICAgICAgICAgICAgICAgbmJ5dGVzID0gc2l6ZSAq
IGNudAogICAgICAgICAgICAgICAgcmF3ID0gZW50c1sxMiAqIGkgKyA4OjEyICogaSArIDEyXQogICAgICAgICAgICAgICAgaWYg
bmJ5dGVzID4gNDoKICAgICAgICAgICAgICAgICAgICBpZiBuYnl0ZXMgPiA0XzAwMF8wMDA6CiAgICAgICAgICAgICAgICAgICAg
ICAgIGNvbnRpbnVlCiAgICAgICAgICAgICAgICAgICAgdm9mZiA9IHN0cnVjdC51bnBhY2soZSArICJJIiwgcmF3KVswXQogICAg
ICAgICAgICAgICAgICAgIHBvcyA9IGYudGVsbCgpCiAgICAgICAgICAgICAgICAgICAgZi5zZWVrKHZvZmYpCiAgICAgICAgICAg
ICAgICAgICAgcmF3ID0gZi5yZWFkKG5ieXRlcykKICAgICAgICAgICAgICAgICAgICBmLnNlZWsocG9zKQogICAgICAgICAgICAg
ICAgZWxzZToKICAgICAgICAgICAgICAgICAgICByYXcgPSByYXdbOm5ieXRlc10KICAgICAgICAgICAgICAgIGlmIHR5cCA9PSAy
OgogICAgICAgICAgICAgICAgICAgIHRhZ3NbdGFnXSA9IHJhdy5zcGxpdChiIlx4MDAiKVswXS5kZWNvZGUoImxhdGluLTEiLCAi
cmVwbGFjZSIpLnN0cmlwKCkKICAgICAgICAgICAgICAgIGVsaWYgdHlwID09IDcgb3IgdHlwID09IDE6CiAgICAgICAgICAgICAg
ICAgICAgdGFnc1t0YWddID0gcmF3CiAgICAgICAgICAgICAgICBlbGlmIHR5cCBpbiAoNSwgMTApOgogICAgICAgICAgICAgICAg
ICAgIHZhbHMgPSBzdHJ1Y3QudW5wYWNrKGUgKyBmbXRbMF0gKiAoMiAqIGNudCksIHJhdykKICAgICAgICAgICAgICAgICAgICB0
YWdzW3RhZ10gPSBbKHZhbHNbMiAqIGtdIC8gdmFsc1syICogayArIDFdKSBpZiB2YWxzWzIgKiBrICsgMV0gZWxzZSAwLjAgZm9y
IGsgaW4gcmFuZ2UoY250KV0KICAgICAgICAgICAgICAgIGVsc2U6CiAgICAgICAgICAgICAgICAgICAgdGFnc1t0YWddID0gbGlz
dChzdHJ1Y3QudW5wYWNrKGUgKyBmbXQgKiBjbnQsIHJhdykpCiAgICAgICAgICAgIHJldHVybiB0YWdzCgogICAgICAgIGlmZDAg
PSByZWFkX2lmZChmaXJzdCkKICAgICAgICBvdXRbImlmZDAiXSA9IGlmZDAKICAgICAgICBmb3IgayBpbiBpZmQwLmdldCgzMzAs
IFtdKSBvciBbXToKICAgICAgICAgICAgdHJ5OgogICAgICAgICAgICAgICAgb3V0WyJzdWJzIl0uYXBwZW5kKHJlYWRfaWZkKGsp
KQogICAgICAgICAgICBleGNlcHQgRXhjZXB0aW9uOgogICAgICAgICAgICAgICAgcGFzcwogICAgICAgIGlmIDM0NjY1IGluIGlm
ZDA6CiAgICAgICAgICAgIHRyeToKICAgICAgICAgICAgICAgIG91dFsiZXhpZiJdID0gcmVhZF9pZmQoaWZkMFszNDY2NV1bMF0p
CiAgICAgICAgICAgIGV4Y2VwdCBFeGNlcHRpb246CiAgICAgICAgICAgICAgICBwYXNzCiAgICAgICAgaWYgMzQ4NTMgaW4gaWZk
MDoKICAgICAgICAgICAgdHJ5OgogICAgICAgICAgICAgICAgb3V0WyJncHMiXSA9IHJlYWRfaWZkKGlmZDBbMzQ4NTNdWzBdKQog
ICAgICAgICAgICBleGNlcHQgRXhjZXB0aW9uOgogICAgICAgICAgICAgICAgcGFzcwogICAgcmV0dXJuIG91dAoKCmRlZiByYXdf
aWZkKHRhZ3MpOgogICAgIiIiVGhlIGZ1bGwtc2l6ZSByYXcgaW1hZ2UgSUZEIG9mIGEgRE5HIChOZXdTdWJmaWxlVHlwZSAwKS4i
IiIKICAgIGZvciB0IGluIFt0YWdzWyJpZmQwIl1dICsgdGFnc1sic3VicyJdOgogICAgICAgIGlmICh0LmdldCgyNTQsIFswXSkg
b3IgWzBdKVswXSA9PSAwIGFuZCAyNTYgaW4gdDoKICAgICAgICAgICAgcmV0dXJuIHQKICAgIHJldHVybiB0YWdzWyJpZmQwIl0K
CgpkZWYgcmVhZF94bXBfdGV4dChwYXRoLCB0YWdzPU5vbmUpOgogICAgaWYgdGFncyBhbmQgNzAwIGluIHRhZ3NbImlmZDAiXToK
ICAgICAgICB2ID0gdGFnc1siaWZkMCJdWzcwMF0KICAgICAgICByZXR1cm4gdi5kZWNvZGUoInV0Zi04IiwgInJlcGxhY2UiKSBp
ZiBpc2luc3RhbmNlKHYsIChieXRlcywgYnl0ZWFycmF5KSkgZWxzZSBzdHIodikKICAgIHdpdGggb3BlbihwYXRoLCAicmIiKSBh
cyBmOgogICAgICAgIGRhdGEgPSBmLnJlYWQoOF8wMDBfMDAwKQogICAgYSA9IGRhdGEuZmluZChiIjx4OnhtcG1ldGEiKQogICAg
aWYgYSA8IDA6CiAgICAgICAgcmV0dXJuICIiCiAgICBiID0gZGF0YS5maW5kKGIiPC94OnhtcG1ldGE+IiwgYSkKICAgIHJldHVy
biBkYXRhW2E6YiArIDEyXS5kZWNvZGUoInV0Zi04IiwgInJlcGxhY2UiKSBpZiBiID4gYSBlbHNlICIiCgoKZGVmIHhtcF92YWx1
ZXMoeG1wKToKICAgICIiIkFsbCBuYW1lc3BhY2U6TmFtZSB2YWx1ZXMgKGF0dHJpYnV0ZSBvciBlbGVtZW50IGZvcm0pIGFzIGEg
ZGljdCBrZXllZCBieSBOYW1lIChESkkgb25lcyB3aW4pLiIiIgogICAgdmFscyA9IHt9CiAgICBmb3IgbSBpbiByZS5maW5kaXRl
cihyJyhbQS1aYS16MC05XC1dKyk6KFtBLVphLXowLTlfXSspPSIoW14iXSopIicsIHhtcCk6CiAgICAgICAgbnMsIGssIHYgPSBt
Lmdyb3VwcygpCiAgICAgICAgaWYgbnMgPT0gImRyb25lLWRqaSIgb3IgayBub3QgaW4gdmFsczoKICAgICAgICAgICAgdmFsc1tr
XSA9IHYKICAgIGZvciBtIGluIHJlLmZpbmRpdGVyKHInPChbQS1aYS16MC05XC1dKyk6KFtBLVphLXowLTlfXSspPihbXjxdKik8
L1wxOlwyPicsIHhtcCk6CiAgICAgICAgbnMsIGssIHYgPSBtLmdyb3VwcygpCiAgICAgICAgaWYgbnMgPT0gImRyb25lLWRqaSIg
b3IgayBub3QgaW4gdmFsczoKICAgICAgICAgICAgdmFsc1trXSA9IHYuc3RyaXAoKQogICAgcmV0dXJuIHZhbHMKCgpkZWYgZm51
bSh2LCBkZWZhdWx0PU5vbmUpOgogICAgaWYgdiBpcyBOb25lOgogICAgICAgIHJldHVybiBkZWZhdWx0CiAgICB0cnk6CiAgICAg
ICAgcmV0dXJuIGZsb2F0KHN0cih2KS5zdHJpcCgpLnJlcGxhY2UoIisiLCAiIikpCiAgICBleGNlcHQgRXhjZXB0aW9uOgogICAg
ICAgIHJldHVybiBkZWZhdWx0CgoKIyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09
PT09PT09PT09PT09PT09PT09PSBwaG90byBtZXRhZGF0YQpkZWYgZ3BzX2Zyb21fZXhpZihnKToKICAgIGRlZiBkbXModiwgcmVm
KToKICAgICAgICBpZiBub3QgdiBvciBsZW4odikgPCAzOgogICAgICAgICAgICByZXR1cm4gTm9uZQogICAgICAgIGQgPSB2WzBd
ICsgdlsxXSAvIDYwLjAgKyB2WzJdIC8gMzYwMC4wCiAgICAgICAgcmV0dXJuIC1kIGlmIHJlZiBpbiAoIlMiLCAiVyIpIGVsc2Ug
ZAogICAgbGF0ID0gZG1zKGcuZ2V0KDIpLCBnLmdldCgxKSkKICAgIGxvbiA9IGRtcyhnLmdldCg0KSwgZy5nZXQoMykpCiAgICBh
bHQgPSBOb25lCiAgICBpZiA2IGluIGc6CiAgICAgICAgYWx0ID0gZ1s2XVswXQogICAgICAgIGlmIGcuZ2V0KDUpIGFuZCAoZ1s1
XVswXSBpZiBpc2luc3RhbmNlKGdbNV0sIChieXRlcywgYnl0ZWFycmF5KSkgZWxzZSBnWzVdKSA9PSAxOgogICAgICAgICAgICBh
bHQgPSAtYWx0CiAgICByZXR1cm4gbGF0LCBsb24sIGFsdAoKCmRlZiByZWFkX3Bob3RvKHBhdGgpOgogICAgIiIiRXZlcnl0aGlu
ZyBhYm91dCBvbmUgcGhvdG8gdGhhdCBwbGFjaW5nIHRoZSBsaW5lIG5lZWRzLiIiIgogICAgcCA9IHsiZmlsZSI6IHBhdGgsICJu
YW1lIjogb3MucGF0aC5iYXNlbmFtZShwYXRoKSwgImV4dCI6IG9zLnBhdGguc3BsaXRleHQocGF0aClbMV0ubG93ZXIoKSwgIm5v
dGVzIjogW119CiAgICB0YWdzID0gTm9uZQogICAgaWYgcFsiZXh0Il0gaW4gKCIuZG5nIiwgIi50aWYiLCAiLnRpZmYiKToKICAg
ICAgICB0cnk6CiAgICAgICAgICAgIHRhZ3MgPSByZWFkX3RpZmZfdGFncyhwYXRoKQogICAgICAgIGV4Y2VwdCBFeGNlcHRpb246
CiAgICAgICAgICAgIHRhZ3MgPSBOb25lCiAgICB4bXAgPSByZWFkX3htcF90ZXh0KHBhdGgsIHRhZ3MpCiAgICBwWyJ4bXAiXSA9
IHhtcAogICAgeCA9IHhtcF92YWx1ZXMoeG1wKQogICAgcFsieCJdID0geAoKICAgIGlmZDAgPSB0YWdzWyJpZmQwIl0gaWYgdGFn
cyBlbHNlIHt9CiAgICBleGlmID0gdGFnc1siZXhpZiJdIGlmIHRhZ3MgZWxzZSB7fQogICAgZ3BzID0gdGFnc1siZ3BzIl0gaWYg
dGFncyBlbHNlIHt9CiAgICBwWyJtYWtlIl0gPSBpZmQwLmdldCgyNzEpIG9yIHguZ2V0KCJNYWtlIikgb3IgIiIKICAgIHBbIm1v
ZGVsIl0gPSBpZmQwLmdldCgyNzIpIG9yIHguZ2V0KCJNb2RlbCIpIG9yICIiCiAgICBwWyJkYXRldGltZSJdID0gZXhpZi5nZXQo
MzY4NjcpIG9yIGlmZDAuZ2V0KDMwNikgb3IgIiIKICAgIHBbIm9yaWVudGF0aW9uIl0gPSAoaWZkMC5nZXQoMjc0KSBvciBbMV0p
WzBdCgogICAgIyBJbWFnZSBzaXplOiB0aGUgRE5HIGRlZmF1bHQgY3JvcCAod2hhdCBMaWdodHJvb20gc2hvd3MpLCBlbHNlIHRo
ZSBpbWFnZSBzaXplLgogICAgVyA9IEggPSBOb25lCiAgICBjcm9wX29yaWdpbiA9ICgwLjAsIDAuMCkKICAgIGlmIHRhZ3MgYW5k
IHBbImV4dCJdID09ICIuZG5nIjoKICAgICAgICByID0gcmF3X2lmZCh0YWdzKQogICAgICAgIGlmIDUwNzIwIGluIHI6CiAgICAg
ICAgICAgIFcsIEggPSBpbnQocm91bmQocls1MDcyMF1bMF0pKSwgaW50KHJvdW5kKHJbNTA3MjBdWzFdKSkKICAgICAgICAgICAg
aWYgNTA3MTkgaW4gcjoKICAgICAgICAgICAgICAgIGNyb3Bfb3JpZ2luID0gKGZsb2F0KHJbNTA3MTldWzBdKSwgZmxvYXQocls1
MDcxOV1bMV0pKQogICAgICAgIGVsaWYgMjU2IGluIHI6CiAgICAgICAgICAgIFcsIEggPSBpbnQoclsyNTZdWzBdKSwgaW50KHJb
MjU3XVswXSkKICAgICAgICBwWyJhY3RpdmVfYXJlYSJdID0gci5nZXQoNTA4MjkpCiAgICBpZiBXIGlzIE5vbmUgYW5kIHBbImV4
dCJdICE9ICIuZG5nIjoKICAgICAgICB0cnk6CiAgICAgICAgICAgIGRzID0gZ2RhbC5PcGVuKHBhdGgpCiAgICAgICAgICAgIFcs
IEggPSBkcy5SYXN0ZXJYU2l6ZSwgZHMuUmFzdGVyWVNpemUKICAgICAgICAgICAgbWQgPSBkcy5HZXRNZXRhZGF0YSgpIG9yIHt9
CiAgICAgICAgICAgIHBbImRhdGV0aW1lIl0gPSBwWyJkYXRldGltZSJdIG9yIG1kLmdldCgiRVhJRl9EYXRlVGltZU9yaWdpbmFs
IiwgIiIpCiAgICAgICAgICAgIHBbIm1ha2UiXSA9IHBbIm1ha2UiXSBvciBtZC5nZXQoIkVYSUZfTWFrZSIsICIiKQogICAgICAg
ICAgICBwWyJtb2RlbCJdID0gcFsibW9kZWwiXSBvciBtZC5nZXQoIkVYSUZfTW9kZWwiLCAiIikKICAgICAgICAgICAgZHMgPSBO
b25lCiAgICAgICAgZXhjZXB0IEV4Y2VwdGlvbjoKICAgICAgICAgICAgcGFzcwogICAgaWYgcFsib3JpZW50YXRpb24iXSBpbiAo
NSwgNiwgNywgOCkgYW5kIFcgYW5kIEg6CiAgICAgICAgVywgSCA9IEgsIFcKICAgICAgICBwWyJub3RlcyJdLmFwcGVuZCgicGhv
dG8gaXMgcm90YXRlZCAocG9ydHJhaXQpIikKICAgIHBbIlciXSwgcFsiSCJdID0gVywgSAogICAgcFsiY3JvcF9vcmlnaW4iXSA9
IGNyb3Bfb3JpZ2luCgogICAgIyBQb3NpdGlvbgogICAgbGF0ID0gZm51bSh4LmdldCgiR3BzTGF0aXR1ZGUiKSkKICAgIGxvbiA9
IGZudW0oeC5nZXQoIkdwc0xvbmdpdHVkZSIpLCBmbnVtKHguZ2V0KCJHcHNMb25ndGl0dWRlIikpKQogICAgaWYgbGF0IGlzIE5v
bmUgb3IgbG9uIGlzIE5vbmU6CiAgICAgICAgbGF0MiwgbG9uMiwgXyA9IGdwc19mcm9tX2V4aWYoZ3BzKQogICAgICAgIGxhdCwg
bG9uID0gbGF0IGlmIGxhdCBpcyBub3QgTm9uZSBlbHNlIGxhdDIsIGxvbiBpZiBsb24gaXMgbm90IE5vbmUgZWxzZSBsb24yCiAg
ICBpZiAobGF0IGlzIE5vbmUgb3IgbG9uIGlzIE5vbmUpIGFuZCBwWyJleHQiXSBpbiAoIi5qcGciLCAiLmpwZWciKToKICAgICAg
ICB0cnk6CiAgICAgICAgICAgIG1kID0gZ2RhbC5PcGVuKHBhdGgpLkdldE1ldGFkYXRhKCkgb3Ige30KCiAgICAgICAgICAgIGRl
ZiBnKGspOgogICAgICAgICAgICAgICAgdiA9IG1kLmdldChrKQogICAgICAgICAgICAgICAgaWYgbm90IHY6CiAgICAgICAgICAg
ICAgICAgICAgcmV0dXJuIE5vbmUKICAgICAgICAgICAgICAgIG4gPSBbZmxvYXQocykgZm9yIHMgaW4gcmUuZmluZGFsbChyIlst
XGQuXSsiLCB2KV0KICAgICAgICAgICAgICAgIHJldHVybiBuWzBdICsgblsxXSAvIDYwICsgblsyXSAvIDM2MDAgaWYgbGVuKG4p
ID49IDMgZWxzZSBOb25lCiAgICAgICAgICAgIGxhLCBsbyA9IGcoIkVYSUZfR1BTTGF0aXR1ZGUiKSwgZygiRVhJRl9HUFNMb25n
aXR1ZGUiKQogICAgICAgICAgICBpZiBsYSBpcyBub3QgTm9uZSBhbmQgbG8gaXMgbm90IE5vbmU6CiAgICAgICAgICAgICAgICBs
YXQgPSAtbGEgaWYgbWQuZ2V0KCJFWElGX0dQU0xhdGl0dWRlUmVmIiwgIk4iKS5zdGFydHN3aXRoKCJTIikgZWxzZSBsYQogICAg
ICAgICAgICAgICAgbG9uID0gLWxvIGlmIG1kLmdldCgiRVhJRl9HUFNMb25naXR1ZGVSZWYiLCAiRSIpLnN0YXJ0c3dpdGgoIlci
KSBlbHNlIGxvCiAgICAgICAgZXhjZXB0IEV4Y2VwdGlvbjoKICAgICAgICAgICAgcGFzcwogICAgcFsibGF0Il0sIHBbImxvbiJd
ID0gbGF0LCBsb24KICAgIHBbImFic19hbHQiXSA9IGZudW0oeC5nZXQoIkFic29sdXRlQWx0aXR1ZGUiKSkKICAgIGlmIHBbImFi
c19hbHQiXSBpcyBOb25lIGFuZCBncHM6CiAgICAgICAgcFsiYWJzX2FsdCJdID0gZ3BzX2Zyb21fZXhpZihncHMpWzJdCiAgICBw
WyJyZWxfYWx0Il0gPSBmbnVtKHguZ2V0KCJSZWxhdGl2ZUFsdGl0dWRlIikpCiAgICBwWyJ5YXciXSA9IGZudW0oeC5nZXQoIkdp
bWJhbFlhd0RlZ3JlZSIpKQogICAgcFsicGl0Y2giXSA9IGZudW0oeC5nZXQoIkdpbWJhbFBpdGNoRGVncmVlIikpCiAgICBwWyJy
b2xsIl0gPSBmbnVtKHguZ2V0KCJHaW1iYWxSb2xsRGVncmVlIiksIDAuMCkKICAgIHBbInJ0ayJdID0geC5nZXQoIlJ0a0ZsYWci
KQogICAgIyBMYXNlciByYW5nZSBmaW5kZXIgKE1hdHJpY2UgNCAvIE0zMCAvIE0zVCk6IHRoZSBncm91bmQgcG9pbnQgYXQgdGhl
IGNlbnRyZSBvZiB0aGUgcGhvdG8uCiAgICBwWyJscmZfc3RhdHVzIl0gPSB4LmdldCgiTFJGU3RhdHVzIiwgIiIpCiAgICBwWyJs
cmZfZGlzdCJdID0gZm51bSh4LmdldCgiTFJGVGFyZ2V0RGlzdGFuY2UiKSkKICAgIHBbImxyZl9sYXQiXSA9IGZudW0oeC5nZXQo
IkxSRlRhcmdldExhdCIpKQogICAgcFsibHJmX2xvbiJdID0gZm51bSh4LmdldCgiTFJGVGFyZ2V0TG9uIikpCiAgICBwWyJscmZf
YWJzYWx0Il0gPSBmbnVtKHguZ2V0KCJMUkZUYXJnZXRBYnNBbHQiKSkKCiAgICAjIExlbnMKICAgIHRyeToKICAgICAgICBwWyJs
ZW5zIl0gPSBsZW5zX21vZGVsKHAsIHgsIGV4aWYpCiAgICBleGNlcHQgU3RvcDoKICAgICAgICBpZiBwWyJ5YXciXSBpcyBub3Qg
Tm9uZSBhbmQgcFsicGl0Y2giXSBpcyBub3QgTm9uZToKICAgICAgICAgICAgcmFpc2UKICAgICAgICBwWyJsZW5zIl0gPSBOb25l
ICAjIG5vIGNhbWVyYSBhbmdsZXMgZWl0aGVyOiBza2lwcGVkIGZvciB0aGF0LCB3aXRoIHRoZSBjbGVhcmVyIG1lc3NhZ2UsIGlu
IHByZXBhcmUKICAgIHBbImNvcnJlY3Rpb25zIl0gPSBbXQogICAgaWYgdGFncyBhbmQgcFsiZXh0Il0gPT0gIi5kbmciOgogICAg
ICAgIHIgPSByYXdfaWZkKHRhZ3MpCiAgICAgICAgcFsiY29ycmVjdGlvbnMiXSA9IGRuZ19jb3JyZWN0aW9ucyhyKQogICAgICAg
IGFhID0gci5nZXQoNTA4MjkpCiAgICAgICAgaWYgYWEgYW5kIGxlbihhYSkgPT0gNDoKICAgICAgICAgICAgVzMsIEgzID0gYWFb
M10gLSBhYVsxXSwgYWFbMl0gLSBhYVswXQogICAgICAgIGVsc2U6CiAgICAgICAgICAgIFczLCBIMyA9IChyLmdldCgyNTYpIG9y
IFtXXSlbMF0sIChyLmdldCgyNTcpIG9yIFtIXSlbMF0KICAgICAgICBmb3Iga2luZCwgYyBpbiBwWyJjb3JyZWN0aW9ucyJdOgog
ICAgICAgICAgICBpZiBraW5kID09ICJ3YXJwIiBhbmQgVzMgYW5kIEgzIGFuZCBwWyJsZW5zIl06CiAgICAgICAgICAgICAgICBw
bCA9IGNbInBsYW5lcyJdWzFdIGlmIGxlbihjWyJwbGFuZXMiXSkgPT0gMyBlbHNlIGNbInBsYW5lcyJdWzBdCiAgICAgICAgICAg
ICAgICBwWyJsZW5zIl1bIndhcnAiXSA9IHsicGxhbmUiOiBwbCwgImN4IjogY1siY3giXSwgImN5IjogY1siY3kiXSwgIlczIjog
ZmxvYXQoVzMpLCAiSDMiOiBmbG9hdChIMyksCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAib3giOiBmbG9h
dChwWyJjcm9wX29yaWdpbiJdWzBdKSwgIm95IjogZmxvYXQocFsiY3JvcF9vcmlnaW4iXVsxXSl9CiAgICAgICAgaWYgcFsiY29y
cmVjdGlvbnMiXToKICAgICAgICAgICAgcFsibm90ZXMiXS5hcHBlbmQoImFwcGxpZXMgdGhlIERORydzIG93biBsZW5zIGNvcnJl
Y3Rpb25zICglcyksIGFzIExpZ2h0cm9vbSBkb2VzIiAlCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICIsICIuam9pbihr
IGZvciBrLCBfIGluIHBbImNvcnJlY3Rpb25zIl0pKQogICAgcmV0dXJuIHAKCgpkZWYgbGVuc19tb2RlbChwLCB4LCBleGlmKToK
ICAgIFcsIEggPSBwWyJXIl0sIHBbIkgiXQogICAgZGV3YXJwID0geC5nZXQoIkRld2FycERhdGEiLCAiIikKICAgIGRld2FycF9h
cHBsaWVkID0gc3RyKHguZ2V0KCJEZXdhcnBGbGFnIiwgIjAiKSkuc3RyaXAoKSA9PSAiMSIKICAgIGlmIHBbImV4dCJdID09ICIu
ZG5nIjoKICAgICAgICBkZXdhcnBfYXBwbGllZCA9IEZhbHNlICAjIGEgcmF3IGZpbGUgaXMgbmV2ZXIgZGV3YXJwZWQgYnkgdGhl
IGRyb25lCiAgICBsZW5zID0geyJrMSI6IDAuMCwgImsyIjogMC4wLCAiazMiOiAwLjAsICJwMSI6IDAuMCwgInAyIjogMC4wLCAi
c291cmNlIjogIiJ9CiAgICBtID0gTm9uZQogICAgaWYgZGV3YXJwOgogICAgICAgIHBhcnQgPSBkZXdhcnAuc3BsaXQoIjsiKVst
MV0KICAgICAgICBudW1zID0gW2ZudW0ocykgZm9yIHMgaW4gcGFydC5zcGxpdCgiLCIpXQogICAgICAgIGlmIGxlbihudW1zKSA+
PSA5IGFuZCBhbGwobiBpcyBub3QgTm9uZSBmb3IgbiBpbiBudW1zWzo5XSk6CiAgICAgICAgICAgIG0gPSBudW1zCiAgICBpZiBt
OgogICAgICAgIGZ4LCBmeSwgY3hvLCBjeW8sIGsxLCBrMiwgcDEsIHAyLCBrMyA9IG1bOjldCiAgICAgICAgbGVucy51cGRhdGUo
Zng9ZngsIGZ5PWZ5LCBjeD1XIC8gMi4wICsgY3hvLCBjeT1IIC8gMi4wICsgY3lvLCBzb3VyY2U9IkRKSSBsZW5zIGNhbGlicmF0
aW9uIikKICAgICAgICBpZiBub3QgZGV3YXJwX2FwcGxpZWQ6CiAgICAgICAgICAgIGxlbnMudXBkYXRlKGsxPWsxLCBrMj1rMiwg
azM9azMsIHAxPXAxLCBwMj1wMikKICAgICAgICBlbHNlOgogICAgICAgICAgICBsZW5zWyJzb3VyY2UiXSArPSAiIChwaG90byBh
bHJlYWR5IGRld2FycGVkKSIKICAgICAgICByZXR1cm4gbGVucwogICAgY2YgPSBmbnVtKHguZ2V0KCJDYWxpYnJhdGVkRm9jYWxM
ZW5ndGgiKSkKICAgIGlmIGNmOgogICAgICAgIGN4ID0gZm51bSh4LmdldCgiQ2FsaWJyYXRlZE9wdGljYWxDZW50ZXJYIiksIFcg
LyAyLjApCiAgICAgICAgY3kgPSBmbnVtKHguZ2V0KCJDYWxpYnJhdGVkT3B0aWNhbENlbnRlclkiKSwgSCAvIDIuMCkKICAgICAg
ICBsZW5zLnVwZGF0ZShmeD1jZiwgZnk9Y2YsIGN4PWN4LCBjeT1jeSwgc291cmNlPSJESkkgY2FsaWJyYXRlZCBmb2NhbCBsZW5n
dGggKG5vIGRpc3RvcnRpb24gZGF0YSkiKQogICAgICAgIHJldHVybiBsZW5zCiAgICBmMzUgPSAoZXhpZi5nZXQoNDE5ODkpIG9y
IFtOb25lXSlbMF0gaWYgZXhpZiBlbHNlIE5vbmUKICAgIGlmIGYzNToKICAgICAgICBmID0gZjM1ICogbWF0aC5oeXBvdChXLCBI
KSAvIDQzLjI2NjYKICAgICAgICBsZW5zLnVwZGF0ZShmeD1mLCBmeT1mLCBjeD1XIC8gMi4wLCBjeT1IIC8gMi4wLCBzb3VyY2U9
IjM1IG1tIGVxdWl2YWxlbnQgZm9jYWwgbGVuZ3RoIChyb3VnaCkiKQogICAgICAgIHJldHVybiBsZW5zCiAgICByYWlzZSBTdG9w
KCIlcyBoYXMgbm8gbGVucyBpbmZvcm1hdGlvbiAobm8gRGV3YXJwRGF0YSBvciBmb2NhbCBsZW5ndGgpLiIgJSBwWyJuYW1lIl0p
CgoKIyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09
PSBnZW9tZXRyeSBoZWxwZXJzCkFfV0dTID0gNjM3ODEzNy4wCkZfV0dTID0gMSAvIDI5OC4yNTcyMjM1NjMKRTIgPSBGX1dHUyAq
ICgyIC0gRl9XR1MpCgoKZGVmIGVjZWYobGF0LCBsb24sIGgpOgogICAgbGEsIGxvID0gbnAucmFkaWFucyhsYXQpLCBucC5yYWRp
YW5zKGxvbikKICAgIG4gPSBBX1dHUyAvIG5wLnNxcnQoMSAtIEUyICogbnAuc2luKGxhKSAqKiAyKQogICAgcmV0dXJuIG5wLnN0
YWNrKFsobiArIGgpICogbnAuY29zKGxhKSAqIG5wLmNvcyhsbyksIChuICsgaCkgKiBucC5jb3MobGEpICogbnAuc2luKGxvKSwg
KG4gKiAoMSAtIEUyKSArIGgpICogbnAuc2luKGxhKV0sIC0xKQoKCmRlZiBuZWRfZnJvbShsYXQwLCBsb24wLCBsYXQsIGxvbiwg
aF9yZWwpOgogICAgIiIiTm9ydGgvRWFzdC9Eb3duIChtKSBvZiBwb2ludHMgZnJvbSB0aGUgY2FtZXJhIGF0IChsYXQwLCBsb24w
KTsgaF9yZWwgPSBwb2ludCBoZWlnaHQgbWludXMgY2FtZXJhIGhlaWdodC4iIiIKICAgIG8gPSBlY2VmKGxhdDAsIGxvbjAsIDAu
MCkKICAgIHB0cyA9IGVjZWYobnAuYXNhcnJheShsYXQsIGZsb2F0KSwgbnAuYXNhcnJheShsb24sIGZsb2F0KSwgbnAuYXNhcnJh
eShoX3JlbCwgZmxvYXQpKQogICAgZCA9IHB0cyAtIG8KICAgIGxhLCBsbyA9IG1hdGgucmFkaWFucyhsYXQwKSwgbWF0aC5yYWRp
YW5zKGxvbjApCiAgICBlID0gLW1hdGguc2luKGxvKSAqIGRbLi4uLCAwXSArIG1hdGguY29zKGxvKSAqIGRbLi4uLCAxXQogICAg
biA9IC1tYXRoLnNpbihsYSkgKiBtYXRoLmNvcyhsbykgKiBkWy4uLiwgMF0gLSBtYXRoLnNpbihsYSkgKiBtYXRoLnNpbihsbykg
KiBkWy4uLiwgMV0gKyBtYXRoLmNvcyhsYSkgKiBkWy4uLiwgMl0KICAgIHUgPSBtYXRoLmNvcyhsYSkgKiBtYXRoLmNvcyhsbykg
KiBkWy4uLiwgMF0gKyBtYXRoLmNvcyhsYSkgKiBtYXRoLnNpbihsbykgKiBkWy4uLiwgMV0gKyBtYXRoLnNpbihsYSkgKiBkWy4u
LiwgMl0KICAgIHJldHVybiBucC5zdGFjayhbbiwgZSwgLXVdLCAtMSkKCgpkZWYgcm90X2JvZHlfdG9fbmVkKHlhdywgcGl0Y2gs
IHJvbGwpOgogICAgeSwgcCwgciA9IG1hcChtYXRoLnJhZGlhbnMsICh5YXcsIHBpdGNoLCByb2xsKSkKICAgIFJ6ID0gbnAuYXJy
YXkoW1ttYXRoLmNvcyh5KSwgLW1hdGguc2luKHkpLCAwXSwgW21hdGguc2luKHkpLCBtYXRoLmNvcyh5KSwgMF0sIFswLCAwLCAx
XV0pCiAgICBSeSA9IG5wLmFycmF5KFtbbWF0aC5jb3MocCksIDAsIG1hdGguc2luKHApXSwgWzAsIDEsIDBdLCBbLW1hdGguc2lu
KHApLCAwLCBtYXRoLmNvcyhwKV1dKQogICAgUnggPSBucC5hcnJheShbWzEsIDAsIDBdLCBbMCwgbWF0aC5jb3MociksIC1tYXRo
LnNpbihyKV0sIFswLCBtYXRoLnNpbihyKSwgbWF0aC5jb3MocildXSkKICAgIHJldHVybiBSeiBAIFJ5IEAgUngKCgpkZWYgbmVk
X3RvX2NhbShuZWQsIHlhdywgcGl0Y2gsIHJvbGwpOgogICAgIiIiQ2FtZXJhIGZyYW1lOiB4IHJpZ2h0LCB5IGRvd24sIHogZm9y
d2FyZCAoYWxvbmcgdGhlIGxlbnMpLiIiIgogICAgYiA9IG5lZCBAIHJvdF9ib2R5X3RvX25lZCh5YXcsIHBpdGNoLCByb2xsKSAg
IyA9IFJeVCAqIHYgZm9yIHJvdyB2ZWN0b3JzCiAgICByZXR1cm4gbnAuc3RhY2soW2JbOiwgMV0sIGJbOiwgMl0sIGJbOiwgMF1d
LCAtMSkKCgpkZWYgZGVsdGFfbWF0cml4KHBhbiwgdGlsdCwgcm9sbCk6CiAgICAiIiJUaGUgY2hlY2sgd2luZG93J3MgbnVkZ2Us
IGEgc21hbGwgdHVybiBvZiB0aGUgY2FtZXJhIGFib3V0IGl0cyBvd24gYXhlcyAoZGVncmVlcykuCiAgICBwYW4gKyB0dXJucyBy
aWdodCwgdGlsdCArIGxvb2tzIHVwLCByb2xsICsgdHVybnMgdGhlIGZyYW1lIGNsb2Nrd2lzZS4gU2FtZSBmb3JtdWxhIGluIHRo
ZSBDIyB3aW5kb3cuIiIiCiAgICBhLCBiLCBnID0gbWFwKG1hdGgucmFkaWFucywgKHBhbiwgdGlsdCwgcm9sbCkpCiAgICBSeSA9
IG5wLmFycmF5KFtbbWF0aC5jb3MoYSksIDAsIG1hdGguc2luKGEpXSwgWzAsIDEsIDBdLCBbLW1hdGguc2luKGEpLCAwLCBtYXRo
LmNvcyhhKV1dKQogICAgUnggPSBucC5hcnJheShbWzEsIDAsIDBdLCBbMCwgbWF0aC5jb3MoYiksIC1tYXRoLnNpbihiKV0sIFsw
LCBtYXRoLnNpbihiKSwgbWF0aC5jb3MoYildXSkKICAgIFJ6ID0gbnAuYXJyYXkoW1ttYXRoLmNvcyhnKSwgLW1hdGguc2luKGcp
LCAwXSwgW21hdGguc2luKGcpLCBtYXRoLmNvcyhnKSwgMF0sIFswLCAwLCAxXV0pCiAgICByZXR1cm4gUnkgQCBSeCBAIFJ6CgoK
ZGVmIGRpc3RvcnQoeCwgeSwgTCk6CiAgICByMiA9IHggKiB4ICsgeSAqIHkKICAgIHJhZCA9IDEgKyBMWyJrMSJdICogcjIgKyBM
WyJrMiJdICogcjIgKiByMiArIExbImszIl0gKiByMiAqIHIyICogcjIKICAgIHhkID0geCAqIHJhZCArIDIgKiBMWyJwMSJdICog
eCAqIHkgKyBMWyJwMiJdICogKHIyICsgMiAqIHggKiB4KQogICAgeWQgPSB5ICogcmFkICsgTFsicDEiXSAqIChyMiArIDIgKiB5
ICogeSkgKyAyICogTFsicDIiXSAqIHggKiB5CiAgICB1LCB2ID0gTFsiZngiXSAqIHhkICsgTFsiY3giXSwgTFsiZnkiXSAqIHlk
ICsgTFsiY3kiXQogICAgdyA9IEwuZ2V0KCJ3YXJwIikKICAgIGlmIHc6CiAgICAgICAgdSwgdiA9IHdhcnBfaW52ZXJzZSh1LCB2
LCB3KQogICAgcmV0dXJuIHUsIHYKCgojID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09
PT09PT09PT09PT09PT09PT09PT09IERORyBsZW5zIGNvcnJlY3Rpb25zIChPcGNvZGVMaXN0MykKIyBMaWdodHJvb20gYXBwbGll
cyBhIERORydzIFdhcnBSZWN0aWxpbmVhciAobGVucyBkaXN0b3J0aW9uKSBhbmQgRml4VmlnbmV0dGVSYWRpYWwgb3Bjb2RlcyB3
aGVuIGl0IG9wZW5zIHRoZQojIGZpbGU7IExpYlJhdyBkb2VzIG5vdC4gU28gdGhlIGVuZ2luZSBhcHBsaWVzIHRoZW0gaXRzZWxm
LCBhbmQgbW92ZXMgdGhlIGxpbmUgYnkgdGhlIHNhbWUgd2FycCwgc28gdGhlIFRJRkYKIyBsb29rcyBsaWtlIHRoZSBETkcgZG9l
cyBpbiBMaWdodHJvb20uIENvb3JkaW5hdGVzOiBzdGFnZS0zIGltYWdlICh0aGUgYWN0aXZlIGFyZWEpLCBwaXhlbCBjZW50cmVz
IGF0IGkgKyAwLjUuCmRlZiBwYXJzZV9vcGNvZGVzKGJsb2IpOgogICAgb3BzID0gW10KICAgIGlmIG5vdCBibG9iIG9yIGxlbihi
bG9iKSA8IDQ6CiAgICAgICAgcmV0dXJuIG9wcwogICAgbiA9IHN0cnVjdC51bnBhY2soIj5JIiwgYmxvYls6NF0pWzBdCiAgICBw
b3MgPSA0CiAgICBmb3IgXyBpbiByYW5nZShtaW4obiwgNjQpKToKICAgICAgICBpZiBwb3MgKyAxNiA+IGxlbihibG9iKToKICAg
ICAgICAgICAgYnJlYWsKICAgICAgICBvaWQsIHZlciwgZmxhZ3MsIG5iID0gc3RydWN0LnVucGFjaygiPklJSUkiLCBibG9iW3Bv
czpwb3MgKyAxNl0pCiAgICAgICAgb3BzLmFwcGVuZCgob2lkLCBibG9iW3BvcyArIDE2OnBvcyArIDE2ICsgbmJdKSkKICAgICAg
ICBwb3MgKz0gMTYgKyBuYgogICAgcmV0dXJuIG9wcwoKCmRlZiBkbmdfY29ycmVjdGlvbnMocmF3X3RhZ3MpOgogICAgIiIiWygn
d2FycCcsIHsuLi59KSAvICgndmlnbmV0dGUnLCB7Li4ufSldIGluIHRoZSBvcmRlciB0aGUgRE5HIGxpc3RzIHRoZW0gKG9ubHkg
dGhlIHR3byBraW5kcyB3ZSBhcHBseSkuIiIiCiAgICBvdXQgPSBbXQogICAgZm9yIG9pZCwgcHJtIGluIHBhcnNlX29wY29kZXMo
cmF3X3RhZ3MuZ2V0KDUxMDIyKSk6CiAgICAgICAgdHJ5OgogICAgICAgICAgICBpZiBvaWQgPT0gMSBhbmQgbGVuKHBybSkgPj0g
NDoKICAgICAgICAgICAgICAgIHBsYW5lcyA9IHN0cnVjdC51bnBhY2soIj5JIiwgcHJtWzo0XSlbMF0KICAgICAgICAgICAgICAg
IHZhbHMgPSBzdHJ1Y3QudW5wYWNrKCI+IiArICJkIiAqICg2ICogcGxhbmVzICsgMiksIHBybVs0OjQgKyA4ICogKDYgKiBwbGFu
ZXMgKyAyKV0pCiAgICAgICAgICAgICAgICBwbCA9IFt2YWxzWzYgKiBpOjYgKiBpICsgNl0gZm9yIGkgaW4gcmFuZ2UocGxhbmVz
KV0KICAgICAgICAgICAgICAgIG91dC5hcHBlbmQoKCJ3YXJwIiwgeyJwbGFuZXMiOiBbbGlzdCh4KSBmb3IgeCBpbiBwbF0sICJj
eCI6IHZhbHNbLTJdLCAiY3kiOiB2YWxzWy0xXX0pKQogICAgICAgICAgICBlbGlmIG9pZCA9PSAzIGFuZCBsZW4ocHJtKSA+PSA1
NjoKICAgICAgICAgICAgICAgIHZhbHMgPSBzdHJ1Y3QudW5wYWNrKCI+N2QiLCBwcm1bOjU2XSkKICAgICAgICAgICAgICAgIG91
dC5hcHBlbmQoKCJ2aWduZXR0ZSIsIHsiayI6IGxpc3QodmFsc1s6NV0pLCAiY3giOiB2YWxzWzVdLCAiY3kiOiB2YWxzWzZdfSkp
CiAgICAgICAgZXhjZXB0IEV4Y2VwdGlvbjoKICAgICAgICAgICAgcGFzcwogICAgcmV0dXJuIG91dAoKCmRlZiBfd25vcm0oVzMs
IEgzLCBjeCwgY3kpOgogICAgY2N4LCBjY3kgPSBjeCAqIFczLCBjeSAqIEgzCiAgICBtID0gbWF4KG1hdGguaHlwb3QoY2N4IC0g
YSwgY2N5IC0gYikgZm9yIGEgaW4gKDAuMCwgVzMpIGZvciBiIGluICgwLjAsIEgzKSkKICAgIHJldHVybiBjY3gsIGNjeSwgbQoK
CmRlZiB3YXJwX2ZvcndhcmQoeGQsIHlkLCBwbGFuZSwgY3gsIGN5LCBXMywgSDMpOgogICAgIiIiRGVzdGluYXRpb24gKGNvcnJl
Y3RlZCkgc3RhZ2UtMyBwb3NpdGlvbiAtPiBzb3VyY2UgKHJhdykgcG9zaXRpb24uIFdhcnBSZWN0aWxpbmVhciwgRE5HIHNwZWMg
MS40LiIiIgogICAga3IwLCBrcjEsIGtyMiwga3IzLCBrdDAsIGt0MSA9IHBsYW5lCiAgICBjY3gsIGNjeSwgbSA9IF93bm9ybShX
MywgSDMsIGN4LCBjeSkKICAgIGR4LCBkeSA9ICh4ZCAtIGNjeCkgLyBtLCAoeWQgLSBjY3kpIC8gbQogICAgcjIgPSBkeCAqIGR4
ICsgZHkgKiBkeQogICAgZiA9IGtyMCArIHIyICogKGtyMSArIHIyICogKGtyMiArIHIyICoga3IzKSkKICAgIHN4ID0gZHggKiBm
ICsga3QwICogMiAqIGR4ICogZHkgKyBrdDEgKiAocjIgKyAyICogZHggKiBkeCkKICAgIHN5ID0gZHkgKiBmICsga3QxICogMiAq
IGR4ICogZHkgKyBrdDAgKiAocjIgKyAyICogZHkgKiBkeSkKICAgIHJldHVybiBjY3ggKyBtICogc3gsIGNjeSArIG0gKiBzeQoK
CmRlZiB3YXJwX2ludmVyc2UodSwgdiwgdyk6CiAgICAiIiJMaW5lIHBvaW50IGluIHRoZSByYXcgKGNyb3BwZWQsIGluZGV4KSBm
cmFtZSAtPiB0aGUgc2FtZSBwb2ludCBpbiB0aGUgY29ycmVjdGVkIChjcm9wcGVkLCBpbmRleCkgZnJhbWUuIiIiCiAgICBzeCwg
c3kgPSB1ICsgMC41ICsgd1sib3giXSwgdiArIDAuNSArIHdbIm95Il0KICAgIHgsIHkgPSBzeCwgc3kKICAgIGZvciBfIGluIHJh
bmdlKDEyKToKICAgICAgICBmeCwgZnkgPSB3YXJwX2ZvcndhcmQoeCwgeSwgd1sicGxhbmUiXSwgd1siY3giXSwgd1siY3kiXSwg
d1siVzMiXSwgd1siSDMiXSkKICAgICAgICB4LCB5ID0geCArIChzeCAtIGZ4KSwgeSArIChzeSAtIGZ5KQogICAgcmV0dXJuIHgg
LSAwLjUgLSB3WyJveCJdLCB5IC0gMC41IC0gd1sib3kiXQoKCmRlZiBfc3JnYl90b19saW4oYSk6CiAgICByZXR1cm4gbnAud2hl
cmUoYSA8PSAwLjA0MDQ1LCBhIC8gMTIuOTIsICgoYSArIDAuMDU1KSAvIDEuMDU1KSAqKiAyLjQpCgoKZGVmIF9saW5fdG9fc3Jn
YihhKToKICAgIGEgPSBucC5jbGlwKGEsIDAuMCwgMS4wKQogICAgcmV0dXJuIG5wLndoZXJlKGEgPD0gMC4wMDMxMzA4LCBhICog
MTIuOTIsIDEuMDU1ICogbnAucG93ZXIoYSwgMSAvIDIuNCkgLSAwLjA1NSkKCgpkZWYgYXBwbHlfY29ycmVjdGlvbnMocmdiLCBj
b3JyLCBzdHJpcD0yNTYpOgogICAgIiIiQXBwbGllcyB0aGUgRE5HJ3Mgd2FycCAvIHZpZ25ldHRlIHRvIGFuIHNSR0IgdWludDE2
IHN0YWdlLTMgaW1hZ2UgKGFueSBzY2FsZTogYWxsIG1hdGhzIGlzIG5vcm1hbGlzZWQpLiIiIgogICAgSDMsIFczID0gcmdiLnNo
YXBlWzoyXQogICAgZm9yIGtpbmQsIGMgaW4gY29ycjoKICAgICAgICBpZiBraW5kID09ICJ2aWduZXR0ZSI6CiAgICAgICAgICAg
IGNjeCwgY2N5LCBtID0gX3dub3JtKFczLCBIMywgY1siY3giXSwgY1siY3kiXSkKICAgICAgICAgICAgeHMgPSAobnAuYXJhbmdl
KFczKSArIDAuNSAtIGNjeCkgLyBtCiAgICAgICAgICAgIGZvciB5MCBpbiByYW5nZSgwLCBIMywgc3RyaXApOgogICAgICAgICAg
ICAgICAgeXMgPSAobnAuYXJhbmdlKHkwLCBtaW4oSDMsIHkwICsgc3RyaXApKSArIDAuNSAtIGNjeSkgLyBtCiAgICAgICAgICAg
ICAgICByMiA9IHlzWzosIE5vbmVdICoqIDIgKyB4c1tOb25lLCA6XSAqKiAyCiAgICAgICAgICAgICAgICBrID0gY1siayJdCiAg
ICAgICAgICAgICAgICBnID0gMSArIHIyICogKGtbMF0gKyByMiAqIChrWzFdICsgcjIgKiAoa1syXSArIHIyICogKGtbM10gKyBy
MiAqIGtbNF0pKSkpCiAgICAgICAgICAgICAgICBibGsgPSBfc3JnYl90b19saW4ocmdiW3kwOnkwICsgc3RyaXBdLmFzdHlwZShu
cC5mbG9hdDMyKSAvIDY1NTM1LjApICogZ1s6LCA6LCBOb25lXQogICAgICAgICAgICAgICAgcmdiW3kwOnkwICsgc3RyaXBdID0g
bnAucm91bmQoX2xpbl90b19zcmdiKGJsaykgKiA2NTUzNS4wKS5hc3R5cGUobnAudWludDE2KQogICAgICAgIGVsaWYga2luZCA9
PSAid2FycCI6CiAgICAgICAgICAgIHNyYyA9IHJnYgogICAgICAgICAgICBvdXQgPSBucC5lbXB0eV9saWtlKHNyYykKICAgICAg
ICAgICAgcGxhbmVzID0gY1sicGxhbmVzIl0KICAgICAgICAgICAgeHMgPSBucC5hcmFuZ2UoVzMsIGR0eXBlPW5wLmZsb2F0NjQp
ICsgMC41CiAgICAgICAgICAgIGZvciB5MCBpbiByYW5nZSgwLCBIMywgc3RyaXApOgogICAgICAgICAgICAgICAgeXkgPSBucC5h
cmFuZ2UoeTAsIG1pbihIMywgeTAgKyBzdHJpcCksIGR0eXBlPW5wLmZsb2F0NjQpICsgMC41CiAgICAgICAgICAgICAgICBYLCBZ
ID0gbnAubWVzaGdyaWQoeHMsIHl5KQogICAgICAgICAgICAgICAgZm9yIGNoIGluIHJhbmdlKDMpOgogICAgICAgICAgICAgICAg
ICAgIHBsID0gcGxhbmVzW2NoXSBpZiBsZW4ocGxhbmVzKSA9PSAzIGVsc2UgcGxhbmVzWzBdCiAgICAgICAgICAgICAgICAgICAg
aWYgY2ggPiAwIGFuZCBsZW4ocGxhbmVzKSAhPSAzOgogICAgICAgICAgICAgICAgICAgICAgICBvdXRbeTA6eTAgKyBzdHJpcCwg
OiwgY2hdID0gYmlsaW5lYXIoc3JjWzosIDosIGNoXSwgc3gsIHN5KQogICAgICAgICAgICAgICAgICAgICAgICBjb250aW51ZQog
ICAgICAgICAgICAgICAgICAgIHN4LCBzeSA9IHdhcnBfZm9yd2FyZChYLCBZLCBwbCwgY1siY3giXSwgY1siY3kiXSwgVzMsIEgz
KQogICAgICAgICAgICAgICAgICAgIHN4LCBzeSA9IHN4IC0gMC41LCBzeSAtIDAuNQogICAgICAgICAgICAgICAgICAgIG91dFt5
MDp5MCArIHN0cmlwLCA6LCBjaF0gPSBiaWxpbmVhcihzcmNbOiwgOiwgY2hdLCBzeCwgc3kpCiAgICAgICAgICAgIHJnYiA9IG91
dAogICAgcmV0dXJuIHJnYgoKCmRlZiBiaWxpbmVhcihpbWcsIHN4LCBzeSk6CiAgICBoLCB3ID0gaW1nLnNoYXBlCiAgICB4MCA9
IG5wLmNsaXAobnAuZmxvb3Ioc3gpLmFzdHlwZShucC5pbnQ2NCksIDAsIHcgLSAyKQogICAgeTAgPSBucC5jbGlwKG5wLmZsb29y
KHN5KS5hc3R5cGUobnAuaW50NjQpLCAwLCBoIC0gMikKICAgIGZ4ID0gbnAuY2xpcChzeCAtIHgwLCAwLjAsIDEuMCkuYXN0eXBl
KG5wLmZsb2F0MzIpCiAgICBmeSA9IG5wLmNsaXAoc3kgLSB5MCwgMC4wLCAxLjApLmFzdHlwZShucC5mbG9hdDMyKQogICAgYSA9
IGltZ1t5MCwgeDBdLmFzdHlwZShucC5mbG9hdDMyKQogICAgYiA9IGltZ1t5MCwgeDAgKyAxXS5hc3R5cGUobnAuZmxvYXQzMikK
ICAgIGMgPSBpbWdbeTAgKyAxLCB4MF0uYXN0eXBlKG5wLmZsb2F0MzIpCiAgICBkID0gaW1nW3kwICsgMSwgeDAgKyAxXS5hc3R5
cGUobnAuZmxvYXQzMikKICAgIHYgPSAoYSAqICgxIC0gZngpICsgYiAqIGZ4KSAqICgxIC0gZnkpICsgKGMgKiAoMSAtIGZ4KSAr
IGQgKiBmeCkgKiBmeQogICAgcmV0dXJuIG5wLmNsaXAobnAucm91bmQodiksIDAsIDY1NTM1KS5hc3R5cGUobnAudWludDE2KQoK
CmRlZiByX2xpbWl0KEwpOgogICAgIiIiTGFyZ2VzdCBub3JtYWxpc2VkIHJhZGl1cyB3aGVyZSB0aGUgZGlzdG9ydGlvbiBzdGls
bCBncm93cyBvdXR3YXJkIChwYXN0IGl0IHRoZSBmb3JtdWxhIGZvbGRzIGJhY2spLiIiIgogICAgazEsIGsyLCBrMyA9IExbImsx
Il0sIExbImsyIl0sIExbImszIl0KICAgIHIgPSAwLjAKICAgIHdoaWxlIHIgPCAzLjA6CiAgICAgICAgciArPSAwLjAwNQogICAg
ICAgIHIyID0gciAqIHIKICAgICAgICBpZiAxICsgMyAqIGsxICogcjIgKyA1ICogazIgKiByMiAqIHIyICsgNyAqIGszICogcjIg
KiogMyA8PSAwLjA1OgogICAgICAgICAgICByZXR1cm4gciAtIDAuMDA1CiAgICByZXR1cm4gMy4wCgoKZGVmIHZpZXdfcmVjdChM
LCBXLCBILCBwYWQ9MC4xNSk6CiAgICByZXR1cm4gKC0oTFsiY3giXSArIHBhZCAqIFcpIC8gTFsiZngiXSwgKFcgLSBMWyJjeCJd
ICsgcGFkICogVykgLyBMWyJmeCJdLAogICAgICAgICAgICAtKExbImN5Il0gKyBwYWQgKiBIKSAvIExbImZ5Il0sIChIIC0gTFsi
Y3kiXSArIHBhZCAqIEgpIC8gTFsiZnkiXSkKCgpkZWYgY2xpcF9zZWcoeDAsIHkwLCB4MSwgeTEsIHJlY3QpOgogICAgeG1pbiwg
eG1heCwgeW1pbiwgeW1heCA9IHJlY3QKICAgIGR4LCBkeSA9IHgxIC0geDAsIHkxIC0geTAKICAgIHQwLCB0MSA9IDAuMCwgMS4w
CiAgICBmb3IgcCwgcSBpbiAoKC1keCwgeDAgLSB4bWluKSwgKGR4LCB4bWF4IC0geDApLCAoLWR5LCB5MCAtIHltaW4pLCAoZHks
IHltYXggLSB5MCkpOgogICAgICAgIGlmIHAgPT0gMDoKICAgICAgICAgICAgaWYgcSA8IDA6CiAgICAgICAgICAgICAgICByZXR1
cm4gTm9uZQogICAgICAgIGVsc2U6CiAgICAgICAgICAgIHQgPSBxIC8gcAogICAgICAgICAgICBpZiBwIDwgMDoKICAgICAgICAg
ICAgICAgIGlmIHQgPiB0MToKICAgICAgICAgICAgICAgICAgICByZXR1cm4gTm9uZQogICAgICAgICAgICAgICAgdDAgPSBtYXgo
dDAsIHQpCiAgICAgICAgICAgIGVsc2U6CiAgICAgICAgICAgICAgICBpZiB0IDwgdDA6CiAgICAgICAgICAgICAgICAgICAgcmV0
dXJuIE5vbmUKICAgICAgICAgICAgICAgIHQxID0gbWluKHQxLCB0KQogICAgcmV0dXJuIHQwLCB0MQoKCmRlZiBwcm9qZWN0X3Jp
bmdzKHJpbmdzLCBMLCBXLCBILCBwYW49MC4wLCB0aWx0PTAuMCwgcm9sbD0wLjAsIHNjYWxlPTEuMCk6CiAgICAiIiJDYW1lcmEt
ZnJhbWUgcmluZ3MgKE54MywgY2xvc2VkIGxvb3ApIC0+IGxpc3Qgb2YgcGl4ZWwgcG9seWxpbmVzIGluc2lkZSAob3IgbmVhcikg
dGhlIHBob3RvLgogICAgc2NhbGU6IHRoZSBjaGVjayB3aW5kb3cncyBzaXplIG51ZGdlICh2aWRlb3MpLCBtdWx0aXBsaWVzIHRo
ZSBmb2NhbCBsZW5ndGguIiIiCiAgICBpZiBzY2FsZSBhbmQgYWJzKHNjYWxlIC0gMS4wKSA+IDFlLTk6CiAgICAgICAgTCA9IGRp
Y3QoTCwgZng9TFsiZngiXSAqIHNjYWxlLCBmeT1MWyJmeSJdICogc2NhbGUpCiAgICBSZCA9IGRlbHRhX21hdHJpeChwYW4sIHRp
bHQsIHJvbGwpCiAgICByZWN0ID0gdmlld19yZWN0KEwsIFcsIEgpCiAgICBybGltID0gcl9saW1pdChMKQogICAgbGluZXMgPSBb
XQogICAgZm9yIHJpbmcgaW4gcmluZ3M6CiAgICAgICAgUCA9IG5wLmFzYXJyYXkocmluZywgZmxvYXQpIEAgUmQKICAgICAgICBu
ID0gbGVuKFApCiAgICAgICAgY3VyID0gW10KICAgICAgICBmb3IgaSBpbiByYW5nZShuKToKICAgICAgICAgICAgYSwgYiA9IFBb
aV0sIFBbKGkgKyAxKSAlIG5dCiAgICAgICAgICAgIGlmIGFbMl0gPCBORUFSIGFuZCBiWzJdIDwgTkVBUjoKICAgICAgICAgICAg
ICAgIGlmIGxlbihjdXIpID4gMToKICAgICAgICAgICAgICAgICAgICBsaW5lcy5hcHBlbmQoY3VyKQogICAgICAgICAgICAgICAg
Y3VyID0gW10KICAgICAgICAgICAgICAgIGNvbnRpbnVlCiAgICAgICAgICAgIHRhLCB0YiA9IDAuMCwgMS4wCiAgICAgICAgICAg
IGlmIGFbMl0gPCBORUFSOgogICAgICAgICAgICAgICAgdGEgPSAoTkVBUiAtIGFbMl0pIC8gKGJbMl0gLSBhWzJdKQogICAgICAg
ICAgICBpZiBiWzJdIDwgTkVBUjoKICAgICAgICAgICAgICAgIHRiID0gKE5FQVIgLSBhWzJdKSAvIChiWzJdIC0gYVsyXSkKICAg
ICAgICAgICAgQSA9IGEgKyAoYiAtIGEpICogdGEKICAgICAgICAgICAgQiA9IGEgKyAoYiAtIGEpICogdGIKICAgICAgICAgICAg
eDAsIHkwLCB4MSwgeTEgPSBBWzBdIC8gQVsyXSwgQVsxXSAvIEFbMl0sIEJbMF0gLyBCWzJdLCBCWzFdIC8gQlsyXQogICAgICAg
ICAgICBjID0gY2xpcF9zZWcoeDAsIHkwLCB4MSwgeTEsIHJlY3QpCiAgICAgICAgICAgIGlmIGMgaXMgTm9uZToKICAgICAgICAg
ICAgICAgIGlmIGxlbihjdXIpID4gMToKICAgICAgICAgICAgICAgICAgICBsaW5lcy5hcHBlbmQoY3VyKQogICAgICAgICAgICAg
ICAgY3VyID0gW10KICAgICAgICAgICAgICAgIGNvbnRpbnVlCiAgICAgICAgICAgIHMwLCBzMSA9IGMKICAgICAgICAgICAgYXgs
IGF5ID0geDAgKyAoeDEgLSB4MCkgKiBzMCwgeTAgKyAoeTEgLSB5MCkgKiBzMAogICAgICAgICAgICBieCwgYnkgPSB4MCArICh4
MSAtIHgwKSAqIHMxLCB5MCArICh5MSAtIHkwKSAqIHMxCiAgICAgICAgICAgIGJyb2tlX3N0YXJ0ID0gdGEgPiAwIG9yIHMwID4g
MAogICAgICAgICAgICBpZiBicm9rZV9zdGFydCBhbmQgbGVuKGN1cikgPiAxOgogICAgICAgICAgICAgICAgbGluZXMuYXBwZW5k
KGN1cikKICAgICAgICAgICAgaWYgYnJva2Vfc3RhcnQgb3Igbm90IGN1cjoKICAgICAgICAgICAgICAgIGN1ciA9IFtdCiAgICAg
ICAgICAgIGsgPSBtYXgoMSwgaW50KG1hdGguY2VpbChtYXRoLmh5cG90KGJ4IC0gYXgsIGJ5IC0gYXkpIC8gTk9STV9TVEVQKSkp
CiAgICAgICAgICAgIHRzID0gbnAubGluc3BhY2UoMC4wLCAxLjAsIGsgKyAxKQogICAgICAgICAgICB4cywgeXMgPSBheCArIChi
eCAtIGF4KSAqIHRzLCBheSArIChieSAtIGF5KSAqIHRzCiAgICAgICAgICAgIGZvciBqIGluIHJhbmdlKDAgaWYgbm90IGN1ciBl
bHNlIDEsIGsgKyAxKToKICAgICAgICAgICAgICAgIGlmIG1hdGguaHlwb3QoeHNbal0sIHlzW2pdKSA+IHJsaW06CiAgICAgICAg
ICAgICAgICAgICAgaWYgbGVuKGN1cikgPiAxOgogICAgICAgICAgICAgICAgICAgICAgICBsaW5lcy5hcHBlbmQoY3VyKQogICAg
ICAgICAgICAgICAgICAgIGN1ciA9IFtdCiAgICAgICAgICAgICAgICAgICAgY29udGludWUKICAgICAgICAgICAgICAgIHUsIHYg
PSBkaXN0b3J0KHhzW2pdLCB5c1tqXSwgTCkKICAgICAgICAgICAgICAgIGN1ci5hcHBlbmQoKGZsb2F0KHUpLCBmbG9hdCh2KSkp
CiAgICAgICAgICAgIGlmIHRiIDwgMS4wIG9yIHMxIDwgMS4wOgogICAgICAgICAgICAgICAgaWYgbGVuKGN1cikgPiAxOgogICAg
ICAgICAgICAgICAgICAgIGxpbmVzLmFwcGVuZChjdXIpCiAgICAgICAgICAgICAgICBjdXIgPSBbXQogICAgICAgIGlmIGxlbihj
dXIpID4gMToKICAgICAgICAgICAgbGluZXMuYXBwZW5kKGN1cikKICAgICMgam9pbiBhIGxpbmUgdGhhdCBydW5zIG92ZXIgdGhl
IHJpbmcncyBzdGFydCBwb2ludAogICAgcmV0dXJuIGxpbmVzCgoKIyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09
PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSBib3VuZGFyeQpkZWYgcmVhZF9ib3VuZGFyeShwYXRoKToKICAg
ICIiIlBvbHlnb25zIGZyb20gS01ML0tNWi9TSFAvR1BLRy9HZW9KU09OIC0+IGxpc3Qgb2Ygb2dyLkdlb21ldHJ5IChwb2x5Z29u
IG9yIG11bHRpcG9seWdvbikgaW4gV0dTODQuIiIiCiAgICBzcmMgPSBwYXRoCiAgICBpZiBwYXRoLmxvd2VyKCkuZW5kc3dpdGgo
Ii5rbXoiKToKICAgICAgICBzcmMgPSAiL3ZzaXppcC8iICsgcGF0aC5yZXBsYWNlKCJcXCIsICIvIikKICAgICAgICBkcyA9IGdk
YWwuT3BlbkV4KHNyYywgZ2RhbC5PRl9WRUNUT1IpCiAgICAgICAgaWYgZHMgaXMgTm9uZToKICAgICAgICAgICAgcmFpc2UgU3Rv
cCgiQ2FuJ3Qgb3BlbiB0aGUgS01aLiIpCiAgICBlbHNlOgogICAgICAgIGRzID0gZ2RhbC5PcGVuRXgocGF0aCwgZ2RhbC5PRl9W
RUNUT1IpCiAgICB3Z3MgPSBvc3IuU3BhdGlhbFJlZmVyZW5jZSgpCiAgICB3Z3MuSW1wb3J0RnJvbUVQU0coNDMyNikKICAgIHdn
cy5TZXRBeGlzTWFwcGluZ1N0cmF0ZWd5KG9zci5PQU1TX1RSQURJVElPTkFMX0dJU19PUkRFUikKICAgIGdlb21zID0gW10KICAg
IGZvciBsaSBpbiByYW5nZShkcy5HZXRMYXllckNvdW50KCkpOgogICAgICAgIGx5ciA9IGRzLkdldExheWVyQnlJbmRleChsaSkK
ICAgICAgICBzciA9IGx5ci5HZXRTcGF0aWFsUmVmKCkKICAgICAgICB0ciA9IE5vbmUKICAgICAgICBpZiBzciBpcyBub3QgTm9u
ZToKICAgICAgICAgICAgc3IuU2V0QXhpc01hcHBpbmdTdHJhdGVneShvc3IuT0FNU19UUkFESVRJT05BTF9HSVNfT1JERVIpCiAg
ICAgICAgICAgIGlmIG5vdCBzci5Jc1NhbWUod2dzKToKICAgICAgICAgICAgICAgIHRyID0gb3NyLkNvb3JkaW5hdGVUcmFuc2Zv
cm1hdGlvbihzciwgd2dzKQogICAgICAgIGZvciBmZWF0IGluIGx5cjoKICAgICAgICAgICAgZyA9IGZlYXQuR2V0R2VvbWV0cnlS
ZWYoKQogICAgICAgICAgICBpZiBnIGlzIE5vbmU6CiAgICAgICAgICAgICAgICBjb250aW51ZQogICAgICAgICAgICBnID0gZy5D
bG9uZSgpCiAgICAgICAgICAgIGlmIHRyOgogICAgICAgICAgICAgICAgZy5UcmFuc2Zvcm0odHIpCiAgICAgICAgICAgIGcuRmxh
dHRlblRvMkQoKQogICAgICAgICAgICBmb3IgcGFydCBpbiBleHBsb2RlKGcpOgogICAgICAgICAgICAgICAgZ2VvbXMuYXBwZW5k
KHBhcnQpCiAgICBpZiBub3QgZ2VvbXM6CiAgICAgICAgcmFpc2UgU3RvcCgiTm8gcGFyY2VsIG91dGxpbmUgKHBvbHlnb24pIGlu
ICVzLiIgJSBvcy5wYXRoLmJhc2VuYW1lKHBhdGgpKQogICAgcmV0dXJuIGdlb21zCgoKZGVmIGV4cGxvZGUoZyk6CiAgICB0ID0g
b2dyLkdUX0ZsYXR0ZW4oZy5HZXRHZW9tZXRyeVR5cGUoKSkKICAgIGlmIHQgPT0gb2dyLndrYlBvbHlnb246CiAgICAgICAgcmV0
dXJuIFtnXQogICAgaWYgdCA9PSBvZ3Iud2tiTGluZVN0cmluZyBvciB0ID09IG9nci53a2JMaW5lYXJSaW5nOgogICAgICAgIG4g
PSBnLkdldFBvaW50Q291bnQoKQogICAgICAgIGlmIG4gPj0gNCBhbmQgZy5HZXRQb2ludF8yRCgwKSA9PSBnLkdldFBvaW50XzJE
KG4gLSAxKToKICAgICAgICAgICAgcmluZyA9IG9nci5HZW9tZXRyeShvZ3Iud2tiTGluZWFyUmluZykKICAgICAgICAgICAgZm9y
IGkgaW4gcmFuZ2Uobik6CiAgICAgICAgICAgICAgICByaW5nLkFkZFBvaW50XzJEKCpnLkdldFBvaW50XzJEKGkpKQogICAgICAg
ICAgICBwb2x5ID0gb2dyLkdlb21ldHJ5KG9nci53a2JQb2x5Z29uKQogICAgICAgICAgICBwb2x5LkFkZEdlb21ldHJ5KHJpbmcp
CiAgICAgICAgICAgIHJldHVybiBbcG9seV0KICAgICAgICByZXR1cm4gW10KICAgIGlmIHQgaW4gKG9nci53a2JNdWx0aVBvbHln
b24sIG9nci53a2JHZW9tZXRyeUNvbGxlY3Rpb24sIG9nci53a2JNdWx0aUxpbmVTdHJpbmcpOgogICAgICAgIG91dCA9IFtdCiAg
ICAgICAgZm9yIGkgaW4gcmFuZ2UoZy5HZXRHZW9tZXRyeUNvdW50KCkpOgogICAgICAgICAgICBvdXQgKz0gZXhwbG9kZShnLkdl
dEdlb21ldHJ5UmVmKGkpLkNsb25lKCkpCiAgICAgICAgcmV0dXJuIG91dAogICAgcmV0dXJuIFtdCgoKZGVmIGxvY2FsX3RtKGxh
dCwgbG9uKToKICAgIHNyID0gb3NyLlNwYXRpYWxSZWZlcmVuY2UoKQogICAgc3IuSW1wb3J0RnJvbVByb2o0KCIrcHJvaj10bWVy
YyArbGF0XzA9JS44ZiArbG9uXzA9JS44ZiAraz0xICt4XzA9MCAreV8wPTAgK2VsbHBzPVdHUzg0ICt1bml0cz1tICtub19kZWZz
IiAlIChsYXQsIGxvbikpCiAgICBzci5TZXRBeGlzTWFwcGluZ1N0cmF0ZWd5KG9zci5PQU1TX1RSQURJVElPTkFMX0dJU19PUkRF
UikKICAgIHJldHVybiBzcgoKCmRlZiBib3VuZGFyeV9yaW5ncyhnZW9tcywgZWFjaF9wYXJjZWw9RmFsc2UpOgogICAgIiIiUmlu
Z3MgKGxvbi9sYXQgYXJyYXlzLCBkZW5zaWZpZWQgZXZlcnkgU1RFUF9NKSBvZiB0aGUgbWVyZ2VkIG91dGxpbmUsIG9yIG9mIGV2
ZXJ5IHBhcmNlbC4iIiIKICAgIGVudiA9IFtnLkdldEVudmVsb3BlKCkgZm9yIGcgaW4gZ2VvbXNdCiAgICBsb24wID0gKG1pbihl
WzBdIGZvciBlIGluIGVudikgKyBtYXgoZVsxXSBmb3IgZSBpbiBlbnYpKSAvIDIKICAgIGxhdDAgPSAobWluKGVbMl0gZm9yIGUg
aW4gZW52KSArIG1heChlWzNdIGZvciBlIGluIGVudikpIC8gMgogICAgd2dzID0gb3NyLlNwYXRpYWxSZWZlcmVuY2UoKQogICAg
d2dzLkltcG9ydEZyb21FUFNHKDQzMjYpCiAgICB3Z3MuU2V0QXhpc01hcHBpbmdTdHJhdGVneShvc3IuT0FNU19UUkFESVRJT05B
TF9HSVNfT1JERVIpCiAgICB0bSA9IGxvY2FsX3RtKGxhdDAsIGxvbjApCiAgICBmd2QgPSBvc3IuQ29vcmRpbmF0ZVRyYW5zZm9y
bWF0aW9uKHdncywgdG0pCiAgICBiYWNrID0gb3NyLkNvb3JkaW5hdGVUcmFuc2Zvcm1hdGlvbih0bSwgd2dzKQogICAgcG9seXMg
PSBbXQogICAgZm9yIGcgaW4gZ2VvbXM6CiAgICAgICAgaCA9IGcuQ2xvbmUoKQogICAgICAgIGguQXNzaWduU3BhdGlhbFJlZmVy
ZW5jZSh3Z3MpCiAgICAgICAgaC5UcmFuc2Zvcm0oZndkKQogICAgICAgIHBvbHlzLmFwcGVuZChoKQogICAgaWYgZWFjaF9wYXJj
ZWw6CiAgICAgICAgc2hhcGVzID0gcG9seXMKICAgIGVsc2U6CiAgICAgICAgdSA9IHBvbHlzWzBdCiAgICAgICAgZm9yIGcgaW4g
cG9seXNbMTpdOgogICAgICAgICAgICB1ID0gdS5VbmlvbihnKQogICAgICAgIHUgPSB1LkJ1ZmZlcigwLjYsIDIpLkJ1ZmZlcigt
MC42LCAyKSAgIyBjbG9zZXMgc2xpdmVycyB1bmRlciB+MSBtIGJldHdlZW4gcGFyY2VscwogICAgICAgIHNoYXBlcyA9IFt1XQog
ICAgcmluZ3MgPSBbXQogICAgYXJlYSA9IDAuMAogICAgZm9yIHMgaW4gc2hhcGVzOgogICAgICAgIGFyZWEgKz0gcy5HZXRBcmVh
KCkKICAgICAgICBmb3IgcG9seSBpbiBleHBsb2RlKHMpOgogICAgICAgICAgICBmb3IgcmkgaW4gcmFuZ2UocG9seS5HZXRHZW9t
ZXRyeUNvdW50KCkpOgogICAgICAgICAgICAgICAgciA9IHBvbHkuR2V0R2VvbWV0cnlSZWYocmkpCiAgICAgICAgICAgICAgICBw
dHMgPSBucC5hcnJheShbci5HZXRQb2ludF8yRChpKSBmb3IgaSBpbiByYW5nZShyLkdldFBvaW50Q291bnQoKSldLCBmbG9hdCkK
ICAgICAgICAgICAgICAgIGlmIGxlbihwdHMpIDwgMzoKICAgICAgICAgICAgICAgICAgICBjb250aW51ZQogICAgICAgICAgICAg
ICAgaWYgbnAuYWxsY2xvc2UocHRzWzBdLCBwdHNbLTFdKToKICAgICAgICAgICAgICAgICAgICBwdHMgPSBwdHNbOi0xXQogICAg
ICAgICAgICAgICAgZGVuc2UgPSBbXQogICAgICAgICAgICAgICAgZm9yIGkgaW4gcmFuZ2UobGVuKHB0cykpOgogICAgICAgICAg
ICAgICAgICAgIGEsIGIgPSBwdHNbaV0sIHB0c1soaSArIDEpICUgbGVuKHB0cyldCiAgICAgICAgICAgICAgICAgICAgayA9IG1h
eCgxLCBpbnQobWF0aC5jZWlsKG5wLmxpbmFsZy5ub3JtKGIgLSBhKSAvIFNURVBfTSkpKQogICAgICAgICAgICAgICAgICAgIGZv
ciBqIGluIHJhbmdlKGspOgogICAgICAgICAgICAgICAgICAgICAgICBkZW5zZS5hcHBlbmQoYSArIChiIC0gYSkgKiAoaiAvIGsp
KQogICAgICAgICAgICAgICAgZGVuc2UgPSBucC5hcnJheShkZW5zZSkKICAgICAgICAgICAgICAgIGxsID0gbnAuYXJyYXkoYmFj
ay5UcmFuc2Zvcm1Qb2ludHMoZGVuc2UudG9saXN0KCkpKVs6LCA6Ml0KICAgICAgICAgICAgICAgIHJpbmdzLmFwcGVuZChsbCkK
ICAgIGlmIGVhY2hfcGFyY2VsOgogICAgICAgIGFyZWEgPSBzdW0ocC5HZXRBcmVhKCkgZm9yIHAgaW4gcG9seXMpCiAgICByZXR1
cm4gcmluZ3MsIGFyZWEgLyA0MDQ2Ljg1NjQyMjQKCgojID09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09
PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09IGdyb3VuZCBoZWlnaHRzCmNsYXNzIERlbToKICAgIGRlZiBfX2luaXRfXyhz
ZWxmLCBwYXRoLCBsYWJlbCk6CiAgICAgICAgc2VsZi5wYXRoLCBzZWxmLmxhYmVsID0gcGF0aCwgbGFiZWwKICAgICAgICBkcyA9
IGdkYWwuT3BlbihwYXRoKQogICAgICAgIHNlbGYuZ3QgPSBkcy5HZXRHZW9UcmFuc2Zvcm0oKQogICAgICAgIGIgPSBkcy5HZXRS
YXN0ZXJCYW5kKDEpCiAgICAgICAgc2VsZi5ub2QgPSBiLkdldE5vRGF0YVZhbHVlKCkKICAgICAgICBzZWxmLmEgPSBiLlJlYWRB
c0FycmF5KCkuYXN0eXBlKG5wLmZsb2F0NjQpCiAgICAgICAgc2VsZi53LCBzZWxmLmggPSBkcy5SYXN0ZXJYU2l6ZSwgZHMuUmFz
dGVyWVNpemUKICAgICAgICBzciA9IG9zci5TcGF0aWFsUmVmZXJlbmNlKCkKICAgICAgICB3a3QgPSBkcy5HZXRQcm9qZWN0aW9u
KCkKICAgICAgICBpZiBub3Qgd2t0OgogICAgICAgICAgICByYWlzZSBTdG9wKCJubyBDUlMiKQogICAgICAgIHNyLkltcG9ydEZy
b21Xa3Qod2t0KQogICAgICAgIHNyLlNldEF4aXNNYXBwaW5nU3RyYXRlZ3kob3NyLk9BTVNfVFJBRElUSU9OQUxfR0lTX09SREVS
KQogICAgICAgIHdncyA9IG9zci5TcGF0aWFsUmVmZXJlbmNlKCkKICAgICAgICB3Z3MuSW1wb3J0RnJvbUVQU0coNDMyNikKICAg
ICAgICB3Z3MuU2V0QXhpc01hcHBpbmdTdHJhdGVneShvc3IuT0FNU19UUkFESVRJT05BTF9HSVNfT1JERVIpCiAgICAgICAgc2Vs
Zi50ciA9IG9zci5Db29yZGluYXRlVHJhbnNmb3JtYXRpb24od2dzLCBzcikKICAgICAgICAjIHZlcnRpY2FsIHVuaXRzOiBmZWV0
IERFTXMgKGNvbW1vbiBpbiBXaXNjb25zaW4gY291bnR5IGRhdGEpIGFyZSBzY2FsZWQgdG8gbWV0cmVzCiAgICAgICAgc2VsZi56
c2NhbGUgPSAxLjAKICAgICAgICB0cnk6CiAgICAgICAgICAgIHZ1ID0gc3IuR2V0QXR0clZhbHVlKCJWRVJUX0NTfFVOSVQiKSBv
ciAiIgogICAgICAgICAgICBpZiAiZm9vdCIgaW4gdnUubG93ZXIoKSBvciAiZmVldCIgaW4gdnUubG93ZXIoKToKICAgICAgICAg
ICAgICAgIHNlbGYuenNjYWxlID0gMC4zMDQ4MDA2MDk2CiAgICAgICAgZXhjZXB0IEV4Y2VwdGlvbjoKICAgICAgICAgICAgcGFz
cwogICAgICAgIGRzID0gTm9uZQoKICAgIGRlZiBzYW1wbGUoc2VsZiwgbG9uLCBsYXQpOgogICAgICAgIGxvbiA9IG5wLmF0bGVh
c3RfMWQobnAuYXNhcnJheShsb24sIGZsb2F0KSkKICAgICAgICBsYXQgPSBucC5hdGxlYXN0XzFkKG5wLmFzYXJyYXkobGF0LCBm
bG9hdCkpCiAgICAgICAgeHkgPSBucC5hcnJheShzZWxmLnRyLlRyYW5zZm9ybVBvaW50cyhucC5zdGFjayhbbG9uLCBsYXRdLCAt
MSkudG9saXN0KCkpKQogICAgICAgIGd0ID0gc2VsZi5ndAogICAgICAgIHB4ID0gKHh5WzosIDBdIC0gZ3RbMF0pIC8gZ3RbMV0g
LSAwLjUKICAgICAgICBweSA9ICh4eVs6LCAxXSAtIGd0WzNdKSAvIGd0WzVdIC0gMC41CiAgICAgICAgb3V0ID0gbnAuZnVsbChs
ZW4obG9uKSwgbnAubmFuKQogICAgICAgIG9rID0gKHB4ID49IDApICYgKHB5ID49IDApICYgKHB4IDw9IHNlbGYudyAtIDEpICYg
KHB5IDw9IHNlbGYuaCAtIDEpCiAgICAgICAgaWYgb2suYW55KCk6CiAgICAgICAgICAgIHgwID0gbnAuZmxvb3IocHhbb2tdKS5h
c3R5cGUoaW50KQogICAgICAgICAgICB5MCA9IG5wLmZsb29yKHB5W29rXSkuYXN0eXBlKGludCkKICAgICAgICAgICAgeDEgPSBu
cC5taW5pbXVtKHgwICsgMSwgc2VsZi53IC0gMSkKICAgICAgICAgICAgeTEgPSBucC5taW5pbXVtKHkwICsgMSwgc2VsZi5oIC0g
MSkKICAgICAgICAgICAgZngsIGZ5ID0gcHhbb2tdIC0geDAsIHB5W29rXSAtIHkwCiAgICAgICAgICAgIGEgPSBzZWxmLmEKICAg
ICAgICAgICAgdiA9IChhW3kwLCB4MF0gKiAoMSAtIGZ4KSAqICgxIC0gZnkpICsgYVt5MCwgeDFdICogZnggKiAoMSAtIGZ5KSAr
IGFbeTEsIHgwXSAqICgxIC0gZngpICogZnkgKyBhW3kxLCB4MV0gKiBmeCAqIGZ5KQogICAgICAgICAgICBiYWQgPSBucC56ZXJv
cyhsZW4odiksIGJvb2wpCiAgICAgICAgICAgIGZvciAoeXksIHh4KSBpbiAoKHkwLCB4MCksICh5MCwgeDEpLCAoeTEsIHgwKSwg
KHkxLCB4MSkpOgogICAgICAgICAgICAgICAgYyA9IGFbeXksIHh4XQogICAgICAgICAgICAgICAgYmFkIHw9IH5ucC5pc2Zpbml0
ZShjKQogICAgICAgICAgICAgICAgaWYgc2VsZi5ub2QgaXMgbm90IE5vbmU6CiAgICAgICAgICAgICAgICAgICAgYmFkIHw9IG5w
LmlzY2xvc2UoYywgc2VsZi5ub2QpCiAgICAgICAgICAgICAgICBiYWQgfD0gYyA8IC0xMDAwCiAgICAgICAgICAgIHZbYmFkXSA9
IG5wLm5hbgogICAgICAgICAgICBvdXRbb2tdID0gdiAqIHNlbGYuenNjYWxlCiAgICAgICAgcmV0dXJuIG91dAoKCmRlZiBmZXRj
aF8zZGVwKGJib3gsIGNhY2hlX2Rpcik6CiAgICAiIiJVU0dTIDNERVAgYmFyZS1lYXJ0aCBlbGV2YXRpb24gKG1ldHJlcywgTkFW
RDg4KSBmb3IgYSBsb24vbGF0IGJveCwgY2FjaGVkLiBSZXR1cm5zIGEgcGF0aCBvciBOb25lLiIiIgogICAgdywgcywgZSwgbiA9
IGJib3gKICAgIGtleSA9ICIzZGVwXyUuNWZfJS41Zl8lLjVmXyUuNWYudGlmIiAlICh3LCBzLCBlLCBuKQogICAgcGF0aCA9IG9z
LnBhdGguam9pbihjYWNoZV9kaXIsIGtleSkKICAgIGlmIG9zLnBhdGguZXhpc3RzKHBhdGgpIGFuZCBvcy5wYXRoLmdldHNpemUo
cGF0aCkgPiAxMDAwOgogICAgICAgIHJldHVybiBwYXRoCiAgICBtbGF0ID0gbWF0aC5yYWRpYW5zKChzICsgbikgLyAyKQogICAg
d20gPSAoZSAtIHcpICogMTExMzIwICogbWF0aC5jb3MobWxhdCkKICAgIGhtID0gKG4gLSBzKSAqIDExMDU0MAogICAgcmVzID0g
bWF4KDEuMCwgbWF4KHdtLCBobSkgLyAzMDAwLjApCiAgICBzeCwgc3kgPSBtYXgoMTYsIGludCh3bSAvIHJlcykpLCBtYXgoMTYs
IGludChobSAvIHJlcykpCiAgICB1cmwgPSAoImh0dHBzOi8vZWxldmF0aW9uLm5hdGlvbmFsbWFwLmdvdi9hcmNnaXMvcmVzdC9z
ZXJ2aWNlcy8zREVQRWxldmF0aW9uL0ltYWdlU2VydmVyL2V4cG9ydEltYWdlIgogICAgICAgICAgICI/YmJveD0lLjZmLCUuNmYs
JS42ZiwlLjZmJmJib3hTUj00MzI2JmltYWdlU1I9NDMyNiZzaXplPSVkLCVkJmZvcm1hdD10aWZmJnBpeGVsVHlwZT1GMzIiCiAg
ICAgICAgICAgIiZub0RhdGFJbnRlcnByZXRhdGlvbj1lc3JpTm9EYXRhTWF0Y2hBbnkmaW50ZXJwb2xhdGlvbj1SU1BfQmlsaW5l
YXJJbnRlcnBvbGF0aW9uJmY9aW1hZ2UiKSAlICh3LCBzLCBlLCBuLCBzeCwgc3kpCiAgICB0cnk6CiAgICAgICAgcmVxID0gdXJs
bGliLnJlcXVlc3QuUmVxdWVzdCh1cmwsIGhlYWRlcnM9eyJVc2VyLUFnZW50IjogInBhcmNlbC1vdmVybGF5LzEuMCJ9KQogICAg
ICAgIHdpdGggdXJsbGliLnJlcXVlc3QudXJsb3BlbihyZXEsIHRpbWVvdXQ9OTApIGFzIHI6CiAgICAgICAgICAgIGRhdGEgPSBy
LnJlYWQoKQogICAgICAgIGlmIGxlbihkYXRhKSA8IDEwMDAgb3IgZGF0YVs6Ml0gbm90IGluIChiIklJIiwgYiJNTSIpOgogICAg
ICAgICAgICByZXR1cm4gTm9uZQogICAgICAgIHRtcCA9IHBhdGggKyAiLnBhcnQudGlmIgogICAgICAgIHdpdGggb3Blbih0bXAs
ICJ3YiIpIGFzIGY6CiAgICAgICAgICAgIGYud3JpdGUoZGF0YSkKICAgICAgICAjIElmIHRoZSBzZXJ2ZXIncyBUSUZGIGNhcnJp
ZXMgbm8gZ2VvcmVmZXJlbmNpbmcsIGdpdmUgaXQgdGhlIGJveCB0aGF0IHdhcyBhc2tlZCBmb3IuCiAgICAgICAgZHMgPSBnZGFs
Lk9wZW4odG1wLCBnZGFsLkdBX1VwZGF0ZSkKICAgICAgICBndCA9IGRzLkdldEdlb1RyYW5zZm9ybShjYW5fcmV0dXJuX251bGw9
VHJ1ZSkKICAgICAgICBpZiBndCBpcyBOb25lIG9yIHR1cGxlKGd0KSA9PSAoMC4wLCAxLjAsIDAuMCwgMC4wLCAwLjAsIDEuMCk6
CiAgICAgICAgICAgIGRzLlNldEdlb1RyYW5zZm9ybSgodywgKGUgLSB3KSAvIGRzLlJhc3RlclhTaXplLCAwLjAsIG4sIDAuMCwg
LShuIC0gcykgLyBkcy5SYXN0ZXJZU2l6ZSkpCiAgICAgICAgICAgIHNycyA9IG9zci5TcGF0aWFsUmVmZXJlbmNlKCkKICAgICAg
ICAgICAgc3JzLkltcG9ydEZyb21FUFNHKDQzMjYpCiAgICAgICAgICAgIGRzLlNldFByb2plY3Rpb24oc3JzLkV4cG9ydFRvV2t0
KCkpCiAgICAgICAgZWxpZiBub3QgZHMuR2V0UHJvamVjdGlvbigpOgogICAgICAgICAgICBzcnMgPSBvc3IuU3BhdGlhbFJlZmVy
ZW5jZSgpCiAgICAgICAgICAgIHNycy5JbXBvcnRGcm9tRVBTRyg0MzI2KQogICAgICAgICAgICBkcy5TZXRQcm9qZWN0aW9uKHNy
cy5FeHBvcnRUb1drdCgpKQogICAgICAgIGRzID0gTm9uZQogICAgICAgIGZvciBqdW5rIGluICh0bXAgKyAiLmF1eC54bWwiLCk6
CiAgICAgICAgICAgIGlmIG9zLnBhdGguZXhpc3RzKGp1bmspOgogICAgICAgICAgICAgICAgb3MucmVtb3ZlKGp1bmspCiAgICAg
ICAgb3MucmVwbGFjZSh0bXAsIHBhdGgpCiAgICAgICAgcmV0dXJuIHBhdGgKICAgIGV4Y2VwdCBFeGNlcHRpb24gYXMgZXg6CiAg
ICAgICAgc2F5KCIgIChVU0dTIGdyb3VuZCBoZWlnaHRzIG5vdCByZWFjaGVkOiAlcykiICUgc3RyKGV4KVs6MTIwXSkKICAgICAg
ICByZXR1cm4gTm9uZQoKCmRlZiBmaW5kX2pvYl9kZW1zKGpvYik6CiAgICAiIiJEVE1zIGZpcnN0LCB0aGVuIERTTXMsIGZyb20g
dGhlIGpvYidzIFBhcmNlbF9DbGlwIGFuZCBUZXJyYSBvdXRwdXRzIChHZW9USUZGcyBvbmx5KS4iIiIKICAgIGlmIG5vdCBqb2Ig
b3Igbm90IG9zLnBhdGguaXNkaXIoam9iKToKICAgICAgICByZXR1cm4gW10KICAgIGZvdW5kID0gW10KICAgIGZvciByb290LCBk
aXJzLCBmaWxlcyBpbiBvcy53YWxrKGpvYik6CiAgICAgICAgZGVwdGggPSByb290W2xlbihqb2IpOl0uY291bnQob3Muc2VwKQog
ICAgICAgIGlmIGRlcHRoID4gNjoKICAgICAgICAgICAgZGlyc1s6XSA9IFtdCiAgICAgICAgICAgIGNvbnRpbnVlCiAgICAgICAg
ZGlyc1s6XSA9IFtkIGZvciBkIGluIGRpcnMgaWYgZC5sb3dlcigpIG5vdCBpbiAoIjAxX3JhdyIsICJtb2RlbHMiLCAiJHJlY3lj
bGUuYmluIikgYW5kIG5vdCBkLnN0YXJ0c3dpdGgoIi4iKV0KICAgICAgICBmb3IgZm4gaW4gZmlsZXM6CiAgICAgICAgICAgIGxv
ID0gZm4ubG93ZXIoKQogICAgICAgICAgICBpZiBub3QgbG8uZW5kc3dpdGgoKCIudGlmIiwgIi50aWZmIikpOgogICAgICAgICAg
ICAgICAgY29udGludWUKICAgICAgICAgICAgaWYgYW55KGsgaW4gbG8gZm9yIGsgaW4gKCJoaWxsc2hhZGUiLCAidGhlcm1hbCIs
ICJzbG9wZSIsICJfdC4iLCAib3J0aG8iLCAicmVzdWx0LnRpZiIpKToKICAgICAgICAgICAgICAgIGNvbnRpbnVlCiAgICAgICAg
ICAgIGtpbmQgPSAwIGlmICgiZHRtIiBpbiBsbyBvciAiZGVtIiBpbiBsbykgZWxzZSAoMSBpZiAiZHNtIiBpbiBsbyBlbHNlIE5v
bmUpCiAgICAgICAgICAgIGlmIGtpbmQgaXMgTm9uZToKICAgICAgICAgICAgICAgIGNvbnRpbnVlCiAgICAgICAgICAgIGZwID0g
b3MucGF0aC5qb2luKHJvb3QsIGZuKQogICAgICAgICAgICBmb3VuZC5hcHBlbmQoKGtpbmQsIC1vcy5wYXRoLmdldG10aW1lKGZw
KSwgZnApKQogICAgZm91bmQuc29ydCgpCiAgICByZXR1cm4gW2ZbMl0gZm9yIGYgaW4gZm91bmRdCgoKIyA9PT09PT09PT09PT09
PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSBkZWNvZGluZwpkZWYgaGF2
ZV9yYXdweSgpOgogICAgdHJ5OgogICAgICAgIGltcG9ydCByYXdweSAgIyBub3FhOiBGNDAxCiAgICAgICAgcmV0dXJuIFRydWUK
ICAgIGV4Y2VwdCBFeGNlcHRpb246CiAgICAgICAgcmV0dXJuIEZhbHNlCgoKZGVmIGRlY29kZShwLCBoYWxmPUZhbHNlKToKICAg
ICIiIlJHQiB1aW50MTYgYXJyYXkgKEgsIFcsIDMpLCBjcm9wcGVkIHRvIHRoZSBzaXplIHRoZSBsZW5zIG51bWJlcnMgcmVmZXIg
dG8uIGhhbGY9VHJ1ZTogaGFsZiBzaXplLiIiIgogICAgaWYgcFsiZXh0Il0gPT0gIi5kbmciOgogICAgICAgIGltcG9ydCByYXdw
eQogICAgICAgIHdpdGggcmF3cHkuaW1yZWFkKHBbImZpbGUiXSkgYXMgcmF3OgogICAgICAgICAgICByZ2IgPSByYXcucG9zdHBy
b2Nlc3ModXNlX2NhbWVyYV93Yj1UcnVlLCBvdXRwdXRfYnBzPTE2LCBub19hdXRvX2JyaWdodD1UcnVlLCBoYWxmX3NpemU9aGFs
ZiwKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIG91dHB1dF9jb2xvcj1yYXdweS5Db2xvclNwYWNlLnNSR0IsIGhp
Z2hsaWdodF9tb2RlPXJhd3B5LkhpZ2hsaWdodE1vZGUuQ2xpcCkKICAgICAgICBpZiBwLmdldCgiY29ycmVjdGlvbnMiKToKICAg
ICAgICAgICAgcmdiID0gYXBwbHlfY29ycmVjdGlvbnMocmdiLCBwWyJjb3JyZWN0aW9ucyJdKQogICAgICAgICMgTGliUmF3IGdp
dmVzIHRoZSBhY3RpdmUgYXJlYTsgdGhlIGxlbnMgbnVtYmVycyByZWZlciB0byB0aGUgRE5HIGRlZmF1bHQgY3JvcCBpbnNpZGUg
aXQuCiAgICAgICAgZiA9IDIgaWYgaGFsZiBlbHNlIDEKICAgICAgICBXLCBIID0gcFsiVyJdLCBwWyJIIl0KICAgICAgICBveCwg
b3kgPSBwWyJjcm9wX29yaWdpbiJdCiAgICAgICAgaGgsIHd3ID0gcmdiLnNoYXBlWzoyXQogICAgICAgIGlmIFcgYW5kIEggYW5k
ICh3dyAqIGYgPj0gVyBhbmQgaGggKiBmID49IEgpOgogICAgICAgICAgICB4MCA9IGludChyb3VuZChveCAvIGYpKSBpZiB3dyAq
IGYgPj0gVyArIG94IGVsc2UgaW50KCh3dyAtIFcgLyBmKSAvLyAyKQogICAgICAgICAgICB5MCA9IGludChyb3VuZChveSAvIGYp
KSBpZiBoaCAqIGYgPj0gSCArIG95IGVsc2UgaW50KChoaCAtIEggLyBmKSAvLyAyKQogICAgICAgICAgICByZ2IgPSByZ2JbeTA6
eTAgKyBpbnQocm91bmQoSCAvIGYpKSwgeDA6eDAgKyBpbnQocm91bmQoVyAvIGYpKV0KICAgICAgICByZXR1cm4gcmdiCiAgICBk
cyA9IGdkYWwuT3BlbihwWyJmaWxlIl0pCiAgICBhID0gZHMuUmVhZEFzQXJyYXkoKQogICAgZHMgPSBOb25lCiAgICBpZiBhLm5k
aW0gPT0gMjoKICAgICAgICBhID0gbnAuc3RhY2soW2EsIGEsIGFdKQogICAgYSA9IG5wLnRyYW5zcG9zZShhWzozXSwgKDEsIDIs
IDApKQogICAgaWYgYS5kdHlwZSA9PSBucC51aW50ODoKICAgICAgICBhID0gYS5hc3R5cGUobnAudWludDE2KSAqIDI1NwogICAg
cmV0dXJuIGEuYXN0eXBlKG5wLnVpbnQxNikKCgpkZWYgd3JpdGVfanBlZyhyZ2IxNiwgcGF0aCwgbWF4X3NpZGU9MjAwMCk6CiAg
ICBoLCB3ID0gcmdiMTYuc2hhcGVbOjJdCiAgICBrID0gbWF4KDEsIGludChtYXRoLmNlaWwobWF4KGgsIHcpIC8gZmxvYXQobWF4
X3NpZGUpKSkpCiAgICBpZiBrID4gMToKICAgICAgICBoaCwgd3cgPSAoaCAvLyBrKSAqIGssICh3IC8vIGspICogawogICAgICAg
IHNtYWxsID0gcmdiMTZbOmhoLCA6d3ddLnJlc2hhcGUoaGggLy8gaywgaywgd3cgLy8gaywgaywgMykubWVhbihheGlzPSgxLCAz
KSkKICAgIGVsc2U6CiAgICAgICAgc21hbGwgPSByZ2IxNi5hc3R5cGUoZmxvYXQpCiAgICBpbWcgPSBucC5jbGlwKHNtYWxsIC8g
MjU3LjAsIDAsIDI1NSkuYXN0eXBlKG5wLnVpbnQ4KQogICAgbWVtID0gZ2RhbC5HZXREcml2ZXJCeU5hbWUoIk1FTSIpLkNyZWF0
ZSgiIiwgaW1nLnNoYXBlWzFdLCBpbWcuc2hhcGVbMF0sIDMsIGdkYWwuR0RUX0J5dGUpCiAgICBmb3IgaSBpbiByYW5nZSgzKToK
ICAgICAgICBtZW0uR2V0UmFzdGVyQmFuZChpICsgMSkuV3JpdGVBcnJheShpbWdbOiwgOiwgaV0pCiAgICBnZGFsLkdldERyaXZl
ckJ5TmFtZSgiSlBFRyIpLkNyZWF0ZUNvcHkocGF0aCwgbWVtLCBvcHRpb25zPVsiUVVBTElUWT04OCJdKQogICAgbWVtID0gTm9u
ZQogICAgYXV4ID0gcGF0aCArICIuYXV4LnhtbCIKICAgIGlmIG9zLnBhdGguZXhpc3RzKGF1eCk6CiAgICAgICAgb3MucmVtb3Zl
KGF1eCkKICAgIHJldHVybiBrCgoKIyA9PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09
PT09PT09PT09PT09PT09PT09PSBwcmVwYXJlCmRlZiBfbWVkaWFfZmlsZXMoZm9sZGVyLCBleHRzKToKICAgIGlmIG5vdCBmb2xk
ZXIgb3Igbm90IG9zLnBhdGguaXNkaXIoZm9sZGVyKToKICAgICAgICByZXR1cm4gW10KICAgIHJldHVybiBzb3J0ZWQob3MucGF0
aC5qb2luKGZvbGRlciwgZikgZm9yIGYgaW4gb3MubGlzdGRpcihmb2xkZXIpCiAgICAgICAgICAgICAgICAgIGlmIGYubG93ZXIo
KS5lbmRzd2l0aChleHRzKSBhbmQgb3MucGF0aC5pc2ZpbGUob3MucGF0aC5qb2luKGZvbGRlciwgZikpIGFuZCAiLnBhcnQuIiBu
b3QgaW4gZi5sb3dlcigpKQoKCmRlZiBjbWRfcHJlcGFyZShhKToKICAgIHQwID0gdGltZS50aW1lKCkKICAgIHBob3Rvc19kaXIg
PSBhLnBob3RvcwogICAgd29yayA9IGEud29yawogICAgb3MubWFrZWRpcnMod29yaywgZXhpc3Rfb2s9VHJ1ZSkKICAgIGZpbGVz
ID0gW29zLnBhdGguYmFzZW5hbWUoZikgZm9yIGYgaW4gX21lZGlhX2ZpbGVzKHBob3Rvc19kaXIsIFBIT1RPX0VYVCldCiAgICBz
dGVtcyA9IHtvcy5wYXRoLnNwbGl0ZXh0KGYpWzBdLmxvd2VyKCkgZm9yIGYgaW4gZmlsZXMgaWYgZi5sb3dlcigpLmVuZHN3aXRo
KCIuZG5nIil9CiAgICBmaWxlcyA9IFtmIGZvciBmIGluIGZpbGVzIGlmIGYubG93ZXIoKS5lbmRzd2l0aCgiLmRuZyIpIG9yIG9z
LnBhdGguc3BsaXRleHQoZilbMF0ubG93ZXIoKSBub3QgaW4gc3RlbXNdCiAgICB2ZmlsZXMgPSBbXQogICAgaWYgbm90IGEubm9f
dmlkZW9zOgogICAgICAgIGZvciBkIGluIFtwaG90b3NfZGlyXSArIGxpc3QoYS52aWRlb3Mgb3IgW10pOgogICAgICAgICAgICBm
b3IgZiBpbiBfbWVkaWFfZmlsZXMoZCwgVklERU9fRVhUKToKICAgICAgICAgICAgICAgIGlmIG9zLnBhdGgubm9ybWNhc2Uob3Mu
cGF0aC5hYnNwYXRoKGYpKSBub3QgaW4ge29zLnBhdGgubm9ybWNhc2Uob3MucGF0aC5hYnNwYXRoKHgpKSBmb3IgeCBpbiB2Zmls
ZXN9OgogICAgICAgICAgICAgICAgICAgIHZmaWxlcy5hcHBlbmQoZikKICAgIGlmIG5vdCBmaWxlcyBhbmQgbm90IHZmaWxlczoK
ICAgICAgICByYWlzZSBTdG9wKCJObyBwaG90b3MgKERORyBvciBKUEcpIG9yIHZpZGVvcyAoTVA0IG9yIE1PVikgaW4gJXMiICUg
IiBvciAiLmpvaW4oW3Bob3Rvc19kaXJdICsgbGlzdChhLnZpZGVvcyBvciBbXSkpKQogICAgcGhvdG9zID0gW10KICAgIHN0aWxs
cyA9IFtdCiAgICBub3RfbWFya2VkID0gW10gICAjIChmaWxlLCByZWFzb24pIGZvciBlYWNoIHBob3RvIG9yIHZpZGVvIGRyb3Bw
ZWQgaGVyZSwgbGlzdGVkIGFnYWluIGluIHRoZSBzdW1tYXJ5CgogICAgZGVmIGRyb3AocGF0aCwgd2h5KToKICAgICAgICBuYW1l
ID0gb3MucGF0aC5iYXNlbmFtZShwYXRoKQogICAgICAgIGlmIHdoeS5zdGFydHN3aXRoKG5hbWUpOgogICAgICAgICAgICB3aHkg
PSAiaXQgIiArIHdoeVtsZW4obmFtZSk6XS5zdHJpcCgiIDoiKQogICAgICAgIGNoZWNrKCIlcyBza2lwcGVkOiAlcyIgJSAobmFt
ZSwgd2h5KSkKICAgICAgICBub3RfbWFya2VkLmFwcGVuZCh7ImZpbGUiOiBwYXRoLCAibmFtZSI6IG5hbWUsICJ3aHkiOiB3aHl9
KQoKICAgIGlmIGZpbGVzOgogICAgICAgIHN0ZXAoIlJlYWRpbmcgJWQgcGhvdG8lcyBpbiAlcyIgJSAobGVuKGZpbGVzKSwgIiIg
aWYgbGVuKGZpbGVzKSA9PSAxIGVsc2UgInMiLCBwaG90b3NfZGlyKSkKICAgIGZvciBmbiBpbiBmaWxlczoKICAgICAgICB0cnk6
CiAgICAgICAgICAgIHAgPSByZWFkX3Bob3RvKG9zLnBhdGguam9pbihwaG90b3NfZGlyLCBmbikpCiAgICAgICAgZXhjZXB0IFN0
b3AgYXMgZXg6CiAgICAgICAgICAgIGRyb3Aob3MucGF0aC5qb2luKHBob3Rvc19kaXIsIGZuKSwgc3RyKGV4KSkKICAgICAgICAg
ICAgY29udGludWUKICAgICAgICBtaXNzID0gW2sgZm9yIGsgaW4gKCJsYXQiLCAibG9uIiwgInlhdyIsICJwaXRjaCIsICJXIikg
aWYgcC5nZXQoaykgaXMgTm9uZV0KICAgICAgICBpZiBtaXNzOgogICAgICAgICAgICBpZiBwLmdldCgiVyIpIGFuZCBwLmdldCgi
bGF0IikgaXMgbm90IE5vbmUgYW5kIHAuZ2V0KCJsb24iKSBpcyBub3QgTm9uZSBhbmQgKCJ5YXciIGluIG1pc3Mgb3IgInBpdGNo
IiBpbiBtaXNzKToKICAgICAgICAgICAgICAgIHN0aWxscy5hcHBlbmQocCkgICMgYSBzdGlsbCB0YWtlbiBmcm9tIGEgdmlkZW86
IGl0cyBhbmdsZXMgY29tZSBmcm9tIHRoYXQgdmlkZW8sIGJlbG93CiAgICAgICAgICAgIGVsc2U6CiAgICAgICAgICAgICAgICBk
cm9wKHBbImZpbGUiXSwgIm5vICVzIGluIGl0cyBtZXRhZGF0YSAobm90IGEgREpJIGRyb25lIHBob3RvPykiICUgIiwgIi5qb2lu
KG1pc3MpKQogICAgICAgICAgICBjb250aW51ZQogICAgICAgIHBob3Rvcy5hcHBlbmQocCkKICAgIGlmIGFueShwWyJleHQiXSA9
PSAiLmRuZyIgZm9yIHAgaW4gcGhvdG9zKSBhbmQgbm90IGhhdmVfcmF3cHkoKToKICAgICAgICBzYXkoIk5FRURfUkFXUFkiKQog
ICAgICAgIHJhaXNlIFN0b3AoIlJlYWRpbmcgRE5HcyBuZWVkcyByYXdweSAoTGliUmF3KSwgd2hpY2ggaXNuJ3QgaW5zdGFsbGVk
IHlldC4iKQogICAgdmlkZW9zID0gW10KICAgIGZmID0gTm9uZQogICAgaWYgdmZpbGVzOgogICAgICAgIGZmID0gZmluZF9mZm1w
ZWcoKQogICAgICAgIGlmIG5vdCBmZjoKICAgICAgICAgICAgc2F5KCJORUVEX0ZGTVBFRyIpCiAgICAgICAgICAgIHJhaXNlIFN0
b3AoIk1hcmtpbmcgdmlkZW9zIG5lZWRzIGZmbXBlZywgd2hpY2ggaXNuJ3QgaW5zdGFsbGVkIHlldC4iKQogICAgICAgIHN0ZXAo
IlJlYWRpbmcgdGhlIGZsaWdodCBkYXRhIGluICVkIHZpZGVvJXMiICUgKGxlbih2ZmlsZXMpLCAiIiBpZiBsZW4odmZpbGVzKSA9
PSAxIGVsc2UgInMiKSkKICAgICAgICBmb3IgdmYgaW4gdmZpbGVzOgogICAgICAgICAgICB0cnk6CiAgICAgICAgICAgICAgICB2
ID0gcmVhZF92aWRlbyh2ZiwgcGhvdG9zKQogICAgICAgICAgICBleGNlcHQgU3RvcCBhcyBleDoKICAgICAgICAgICAgICAgIGRy
b3AodmYsIHN0cihleCkpCiAgICAgICAgICAgICAgICBjb250aW51ZQogICAgICAgICAgICBleGNlcHQgRXhjZXB0aW9uIGFzIGV4
OgogICAgICAgICAgICAgICAgZHJvcCh2ZiwgIml0IGNvdWxkbid0IGJlIHJlYWQgKCVzKS4iICUgZXgpCiAgICAgICAgICAgICAg
ICBjb250aW51ZQogICAgICAgICAgICBzYXkoIiAgJXM6ICVkeCVkLCAlLjBmIHMsICVkIGZsaWdodC1kYXRhIHJlYWRpbmdzIGZy
b20gJXMiICUgKAogICAgICAgICAgICAgICAgdlsibmFtZSJdLCB2WyJXIl0sIHZbIkgiXSwgdlsiZnJhbWVzIl0gLyB2WyJmcHMi
XSwgdlsic2FtcGxlcyJdLCB2WyJ0ZWxlbWV0cnlfc291cmNlIl0pKQogICAgICAgICAgICB2aWRlb3MuYXBwZW5kKHYpCiAgICBz
dGlsbF9zcmMgPSBtYXRjaF9zdGlsbHMoc3RpbGxzLCBbcGhvdG9zX2Rpcl0gKyBsaXN0KGEudmlkZW9zIG9yIFtdKSwgdmlkZW9z
LCBwaG90b3MsIGRyb3ApCiAgICBpZiBub3QgcGhvdG9zIGFuZCBub3QgdmlkZW9zIGFuZCBub3Qgc3RpbGxfc3JjOgogICAgICAg
IHJhaXNlIFN0b3AoIk5vbmUgb2YgdGhlIHBob3RvcyBvciB2aWRlb3MgaGFzIHRoZSBkcm9uZSBwb3NpdGlvbiBhbmQgY2FtZXJh
IGFuZ2xlcyB0aGUgbGluZSBuZWVkcy4iKQoKICAgIHN0ZXAoIlJlYWRpbmcgdGhlIGJvdW5kYXJ5ICVzIiAlIG9zLnBhdGguYmFz
ZW5hbWUoYS5ib3VuZGFyeSkpCiAgICBnZW9tcyA9IHJlYWRfYm91bmRhcnkoYS5ib3VuZGFyeSkKICAgIHJpbmdzX2xsLCBhY3Jl
cyA9IGJvdW5kYXJ5X3JpbmdzKGdlb21zLCBhLmVhY2hfcGFyY2VsKQogICAgbnB0cyA9IHN1bShsZW4ocikgZm9yIHIgaW4gcmlu
Z3NfbGwpCiAgICBzYXkoIiAgJXMsICUuMWYgYWNyZXMsICVkIG91dGxpbmUlcywgJWQgcG9pbnRzIiAlICgiZWFjaCBwYXJjZWwi
IGlmIGEuZWFjaF9wYXJjZWwgZWxzZSAibWVyZ2VkIG91dGxpbmUiLCBhY3JlcywKICAgICAgICAgICAgICAgICAgICAgICAgICAg
ICAgICAgICAgICAgICAgICAgICAgICAgICBsZW4ocmluZ3NfbGwpLCAiIiBpZiBsZW4ocmluZ3NfbGwpID09IDEgZWxzZSAicyIs
IG5wdHMpKQoKICAgICMgLS0tLSBncm91bmQgaGVpZ2h0cwogICAgYWxscHRzID0gbnAudnN0YWNrKHJpbmdzX2xsKQogICAgbG9u
cyA9IGxpc3QoYWxscHRzWzosIDBdKSArIFtwWyJsb24iXSBmb3IgcCBpbiBwaG90b3NdICsgW3BbImxyZl9sb24iXSBmb3IgcCBp
biBwaG90b3MgaWYgcFsibHJmX2xvbiJdXQogICAgbGF0cyA9IGxpc3QoYWxscHRzWzosIDFdKSArIFtwWyJsYXQiXSBmb3IgcCBp
biBwaG90b3NdICsgW3BbImxyZl9sYXQiXSBmb3IgcCBpbiBwaG90b3MgaWYgcFsibHJmX2xhdCJdXQogICAgZm9yIHYgaW4gdmlk
ZW9zICsgW3N2IGZvciBfLCBzdiwgXyBpbiBzdGlsbF9zcmNdOgogICAgICAgIGxvbnMgKz0gW2Zsb2F0KHZbInRyYWNrIl1bImxv
biJdLm1pbigpKSwgZmxvYXQodlsidHJhY2siXVsibG9uIl0ubWF4KCkpXQogICAgICAgIGxhdHMgKz0gW2Zsb2F0KHZbInRyYWNr
Il1bImxhdCJdLm1pbigpKSwgZmxvYXQodlsidHJhY2siXVsibGF0Il0ubWF4KCkpXQogICAgcGFkID0gMC4wMDMKICAgIGJib3gg
PSAobWluKGxvbnMpIC0gcGFkLCBtaW4obGF0cykgLSBwYWQsIG1heChsb25zKSArIHBhZCwgbWF4KGxhdHMpICsgcGFkKQogICAg
ZGVtcyA9IFtdCiAgICBpZiBub3QgYS5ub18zZGVwOgogICAgICAgIHN0ZXAoIkdldHRpbmcgZ3JvdW5kIGhlaWdodHMgKFVTR1Mg
M0RFUCBsaWRhcikiKQogICAgICAgIHB0aCA9IGZldGNoXzNkZXAoYmJveCwgd29yaykKICAgICAgICBpZiBwdGg6CiAgICAgICAg
ICAgIHRyeToKICAgICAgICAgICAgICAgIGRlbXMuYXBwZW5kKERlbShwdGgsICJVU0dTIDNERVAgbGlkYXIgZ3JvdW5kIikpCiAg
ICAgICAgICAgIGV4Y2VwdCBFeGNlcHRpb24gYXMgZXg6CiAgICAgICAgICAgICAgICBzYXkoIiAgKDNERVAgZmlsZSB1bnJlYWRh
YmxlOiAlcykiICUgZXgpCiAgICBmb3IgcHRoIGluIGZpbmRfam9iX2RlbXMoYS5qb2IpWzo0XToKICAgICAgICB0cnk6CiAgICAg
ICAgICAgIGRlbXMuYXBwZW5kKERlbShwdGgsIG9zLnBhdGguYmFzZW5hbWUocHRoKSkpCiAgICAgICAgZXhjZXB0IEV4Y2VwdGlv
bjoKICAgICAgICAgICAgcGFzcwogICAgaWYgZGVtczoKICAgICAgICBzYXkoIiAgR3JvdW5kIGhlaWdodHMgZnJvbTogIiArICI7
ICIuam9pbihkLmxhYmVsIGZvciBkIGluIGRlbXMpKQogICAgZWxzZToKICAgICAgICB3aHkgPSAiVVNHUyBsaWRhciB0dXJuZWQg
b2ZmIiBpZiBhLm5vXzNkZXAgZWxzZSAiY291bGRuJ3QgcmVhY2ggVVNHUyIKICAgICAgICBjaGVjaygiTm8gZ3JvdW5kIGhlaWdo
dHMgZm91bmQgKCVzLCBhbmQgbm8gRFRNL0RTTSBpbiB0aGUgam9iKTogdGhlIGJvdW5kYXJ5IGlzIGxhaWQgb24gZmxhdCBncm91
bmQsIHNvIG9uIGhpbGx5IGdyb3VuZCBleHBlY3QgdG8gZHJhZyB0aGUgbGluZSBpbnRvIHBsYWNlLiIgJSB3aHkpCgogICAgIyAt
LS0tIGVhY2ggcGhvdG8KICAgIHNlc3Npb24gPSB7InZlcnNpb24iOiBfX3ZlcnNpb25fXywgInBob3Rvc19kaXIiOiBwaG90b3Nf
ZGlyLCAiYm91bmRhcnkiOiBhLmJvdW5kYXJ5LCAiYWNyZXMiOiBhY3JlcywKICAgICAgICAgICAgICAgImVhY2hfcGFyY2VsIjog
Ym9vbChhLmVhY2hfcGFyY2VsKSwgInBob3RvcyI6IFtdLCAibm90X21hcmtlZCI6IG5vdF9tYXJrZWR9CiAgICBmb3IgaWR4LCBw
IGluIGVudW1lcmF0ZShwaG90b3MpOgogICAgICAgIHN0ZXAoIlBsYWNpbmcgdGhlIGJvdW5kYXJ5IG9uICVzICglZCBvZiAlZCki
ICUgKHBbIm5hbWUiXSwgaWR4ICsgMSwgbGVuKHBob3RvcykpKQogICAgICAgIGluZm8gPSBwbGFjZV9waG90byhwLCByaW5nc19s
bCwgZGVtcykKICAgICAgICAjIHByZXZpZXcKICAgICAgICByZ2IgPSBkZWNvZGUocCwgaGFsZj1UcnVlKQogICAgICAgIHByZXYg
PSBvcy5wYXRoLmpvaW4od29yaywgInByZXZpZXdfJTAyZC5qcGciICUgaWR4KQogICAgICAgIGsgPSB3cml0ZV9qcGVnKHJnYiwg
cHJldiwgMTgwMCkKICAgICAgICBzY2FsZSA9IChyZ2Iuc2hhcGVbMV0gLy8gaykgLyBmbG9hdChwWyJXIl0pCiAgICAgICAgZGVs
IHJnYgogICAgICAgIEwgPSBwWyJsZW5zIl0KICAgICAgICBsaW5lcyA9IHByb2plY3RfcmluZ3MoaW5mb1sicmluZ3NfY2FtIl0s
IEwsIHBbIlciXSwgcFsiSCJdKQogICAgICAgIGludmlldyA9IHN1bShsZW4obCkgZm9yIGwgaW4gbGluZXMpCiAgICAgICAgaWYg
aW52aWV3ID09IDA6CiAgICAgICAgICAgIGNoZWNrKCIlczogdGhlIGJvdW5kYXJ5IGlzbid0IGluIHRoaXMgcGhvdG8ncyB2aWV3
IChjYW1lcmEgZmFjZXMgYXdheSBvciBpdCdzIHBhc3QgdGhlIGVkZ2VzKS4iICUgcFsibmFtZSJdKQogICAgICAgIHJpbmdfZmls
ZSA9IG9zLnBhdGguam9pbih3b3JrLCAicmluZ3NfJTAyZC5iaW4iICUgaWR4KQogICAgICAgIHdyaXRlX3JpbmdzKHJpbmdfZmls
ZSwgaW5mb1sicmluZ3NfY2FtIl0pCiAgICAgICAgc2Vzc2lvblsicGhvdG9zIl0uYXBwZW5kKHsKICAgICAgICAgICAgImtpbmQi
OiAicGhvdG8iLCAibmFtZSI6IHBbIm5hbWUiXSwgImZpbGUiOiBwWyJmaWxlIl0sICJleHQiOiBwWyJleHQiXSwgIlciOiBwWyJX
Il0sICJIIjogcFsiSCJdLAogICAgICAgICAgICAiY3JvcF9vcmlnaW4iOiBwWyJjcm9wX29yaWdpbiJdLCAib3JpZW50YXRpb24i
OiBwWyJvcmllbnRhdGlvbiJdLAogICAgICAgICAgICAibGVucyI6IEwsICJybGltIjogcl9saW1pdChMKSwgInByZXZpZXciOiBw
cmV2LCAicHJldmlld19zY2FsZSI6IHNjYWxlLCAicmluZ3MiOiByaW5nX2ZpbGUsCiAgICAgICAgICAgICJtZXRob2QiOiBpbmZv
WyJtZXRob2QiXSwgImxhdCI6IHBbImxhdCJdLCAibG9uIjogcFsibG9uIl0sICJ5YXciOiBwWyJ5YXciXSwgInBpdGNoIjogcFsi
cGl0Y2giXSwKICAgICAgICAgICAgInJvbGwiOiBwWyJyb2xsIl0sICJtYWtlIjogcFsibWFrZSJdLCAibW9kZWwiOiBwWyJtb2Rl
bCJdLCAiZGF0ZXRpbWUiOiBwWyJkYXRldGltZSJdLAogICAgICAgICAgICAiYWJzX2FsdCI6IHBbImFic19hbHQiXSwgImhlaWdo
dF9hYm92ZV9ncm91bmQiOiBpbmZvLmdldCgiaGFnIiksICJpbl92aWV3IjogaW52aWV3ID4gMH0pCiAgICAgICAgc2F5KCIgICVz
OiBjYW1lcmEgJS4wZiBtIGFib3ZlIHRoZSBncm91bmQsIGxvb2tpbmcgJS4wZiBkZWcgZG93biwgaGVhZGluZyAlLjBmIGRlZy4g
JXMiICUgKAogICAgICAgICAgICBwWyJuYW1lIl0sIGluZm8uZ2V0KCJoYWciKSBvciBmbG9hdCgibmFuIiksIC1wWyJwaXRjaCJd
LCBwWyJ5YXciXSAlIDM2MCwgaW5mb1sibWV0aG9kIl0pKQogICAgICAgIGZvciBuIGluIHBbIm5vdGVzIl06CiAgICAgICAgICAg
IHNheSgiICAlczogJXMiICUgKHBbIm5hbWUiXSwgbikpCiAgICAgICAgZm9yIG4gaW4gaW5mb1siY2hlY2tzIl06CiAgICAgICAg
ICAgIGNoZWNrKCIlczogJXMiICUgKHBbIm5hbWUiXSwgbikpCgogICAgIyAtLS0tIGVhY2ggdmlkZW8KICAgIHRpZXMgPSBkYXR1
bV90aWUocGhvdG9zLCBkZW1zKSBpZiAodmlkZW9zIG9yIHN0aWxsX3NyYykgZWxzZSBbXQogICAgZm9yIGlkeCwgdiBpbiBlbnVt
ZXJhdGUodmlkZW9zKToKICAgICAgICBzdGVwKCJQbGFjaW5nIHRoZSBib3VuZGFyeSBvbiAlcyAodmlkZW8gJWQgb2YgJWQpIiAl
ICh2WyJuYW1lIl0sIGlkeCArIDEsIGxlbih2aWRlb3MpKSkKICAgICAgICB0cnk6CiAgICAgICAgICAgIGluZm8gPSBwcmVwYXJl
X3ZpZGVvKHYsIHJpbmdzX2xsLCBkZW1zLCB0aWVzLCB3b3JrLCBpZHgsIGZmKQogICAgICAgIGV4Y2VwdCBTdG9wIGFzIGV4Ogog
ICAgICAgICAgICBkcm9wKHZbImZpbGUiXSwgc3RyKGV4KSkKICAgICAgICAgICAgY29udGludWUKICAgICAgICB0ayA9IHZbInRy
YWNrIl0KICAgICAgICBpID0gaW5mb1siZnJhbWUiXQogICAgICAgIHNlc3Npb25bInBob3RvcyJdLmFwcGVuZCh7CiAgICAgICAg
ICAgICJraW5kIjogInZpZGVvIiwgIm5hbWUiOiB2WyJuYW1lIl0sICJmaWxlIjogdlsiZmlsZSJdLCAiZXh0Ijogb3MucGF0aC5z
cGxpdGV4dCh2WyJuYW1lIl0pWzFdLmxvd2VyKCksCiAgICAgICAgICAgICJXIjogdlsiVyJdLCAiSCI6IHZbIkgiXSwgImxlbnMi
OiB2WyJsZW5zIl0sICJybGltIjogMy4wLCAicHJldmlldyI6IGluZm9bInByZXZpZXciXSwKICAgICAgICAgICAgInByZXZpZXdf
c2NhbGUiOiBpbmZvWyJwcmV2aWV3X3NjYWxlIl0sICJyaW5ncyI6IGluZm9bInJpbmdzIl0sICJtZXRob2QiOiBpbmZvWyJtZXRo
b2QiXSwKICAgICAgICAgICAgImxhdCI6IGZsb2F0KHRrWyJsYXQiXVtpXSksICJsb24iOiBmbG9hdCh0a1sibG9uIl1baV0pLCAi
eWF3IjogZmxvYXQodGtbInlhdyJdW2ldKSwKICAgICAgICAgICAgInBpdGNoIjogZmxvYXQodGtbInBpdGNoIl1baV0pLCAicm9s
bCI6IGZsb2F0KHRrWyJyb2xsIl1baV0pLCAibW9kZWwiOiB2WyJtb2RlbCJdLCAiZGF0ZXRpbWUiOiB2WyJkYXRldGltZSJdLAog
ICAgICAgICAgICAiaGVpZ2h0X2Fib3ZlX2dyb3VuZCI6IGluZm9bImhhZyJdLCAiaW5fdmlldyI6IGluZm9bImluX3ZpZXciXSwK
ICAgICAgICAgICAgInZpZGVvIjogeyJ0cmFjayI6IGluZm9bInRyYWNrIl0sICJmcmFtZXMiOiB2WyJmcmFtZXMiXSwgImZwcyI6
IHZbImZwcyJdLCAiZnBzX251bSI6IHZbImZwc19udW0iXSwKICAgICAgICAgICAgICAgICAgICAgICJmcHNfZGVuIjogdlsiZnBz
X2RlbiJdLCAicHJldmlld190aW1lIjogaW5mb1sidGltZSJdLCAidGVsZW1ldHJ5IjogdlsidGVsZW1ldHJ5X3NvdXJjZSJdfX0p
CiAgICAgICAgc2F5KCIgICVzOiBjYW1lcmEgYWJvdXQgJS4wZiBtIGFib3ZlIHRoZSBncm91bmQ7IGNoZWNrIHdpbmRvdyBzaG93
cyB0aGUgZnJhbWUgYXQgJS4xZiBzLiAlcyBMZW5zOiAlcy4iICUgKAogICAgICAgICAgICB2WyJuYW1lIl0sIGluZm9bImhhZyJd
IGlmIGluZm9bImhhZyJdIGlzIG5vdCBOb25lIGVsc2UgZmxvYXQoIm5hbiIpLCBpbmZvWyJ0aW1lIl0sIGluZm9bIm1ldGhvZCJd
LCB2WyJsZW5zIl1bInNvdXJjZSJdKSkKICAgICAgICBmb3IgbiBpbiB2WyJjaGVja3MiXToKICAgICAgICAgICAgY2hlY2soIiVz
OiAlcyIgJSAodlsibmFtZSJdLCBuKSkKICAgICMgLS0tLSBlYWNoIHN0aWxsIHRha2VuIGZyb20gYSB2aWRlbzogdGhhdCB2aWRl
bydzIHBvc2l0aW9uIGFuZCBjYW1lcmEgYW5nbGVzIGF0IHRoZSBzdGlsbCdzIGZyYW1lCiAgICBwbGFjZWQgPSB7fQogICAgZm9y
IGlkeCwgKHAsIHYsIGZyKSBpbiBlbnVtZXJhdGUoc3RpbGxfc3JjKToKICAgICAgICBzdGVwKCJQbGFjaW5nIHRoZSBib3VuZGFy
eSBvbiAlcyAoZnJhbWUgJWQgb2YgJXMpIiAlIChwWyJuYW1lIl0sIGZyLCB2WyJuYW1lIl0pKQogICAgICAgIG5jaGsgPSBsZW4o
dlsiY2hlY2tzIl0pCiAgICAgICAgaWYgdlsiZmlsZSJdIG5vdCBpbiBwbGFjZWQ6CiAgICAgICAgICAgIHBsYWNlZFt2WyJmaWxl
Il1dID0gcGxhY2VfdmlkZW8odiwgcmluZ3NfbGwsIGRlbXMsIHRpZXMpCiAgICAgICAgaW5mbyA9IHBsYWNlZFt2WyJmaWxlIl1d
CiAgICAgICAgdGsgPSB2WyJ0cmFjayJdCiAgICAgICAgcmluZ19lY2VmID0gW2VjZWYocls6LCAxXSwgcls6LCAwXSwgeikgZm9y
IHIsIHogaW4gemlwKHJpbmdzX2xsLCBpbmZvWyJ6ZyJdKV0KICAgICAgICByaW5nc19jYW0gPSBmcmFtZV9yaW5ncyhyaW5nX2Vj
ZWYsIHRrLCBpbmZvWyJ6YyJdLCBmcikKICAgICAgICBXLCBIID0gcFsiVyJdLCBwWyJIIl0KICAgICAgICBrID0gVyAvIGZsb2F0
KHZbIlciXSkKICAgICAgICBMID0gZGljdCh2WyJsZW5zIl0pCiAgICAgICAgTC51cGRhdGUoZng9TFsiZngiXSAqIGssIGZ5PUxb
ImZ5Il0gKiBrLCBjeD1XIC8gMi4wLCBjeT1IIC8gMi4wLAogICAgICAgICAgICAgICAgIHNvdXJjZT1MWyJzb3VyY2UiXS5yZXBs
YWNlKCI7IHZpZGVvIHRha2VuIGFzIGFscmVhZHkgbGVucy1jb3JyZWN0ZWQiLCAiIikgKyAiICh0aGUgdmlkZW8ncyBsZW5zKSIp
CiAgICAgICAgaWYgYWJzKEggLyBmbG9hdChXKSAtIHZbIkgiXSAvIGZsb2F0KHZbIlciXSkpID4gMC4wMToKICAgICAgICAgICAg
Y2hlY2soIiVzIGlzICVkeCVkIGJ1dCAlcyBpcyAlZHglZDsgaWYgdGhlIHN0aWxsIHdhcyBjcm9wcGVkLCBudWRnZSB0aGUgbGlu
ZS4iICUgKAogICAgICAgICAgICAgICAgcFsibmFtZSJdLCBXLCBILCB2WyJuYW1lIl0sIHZbIlciXSwgdlsiSCJdKSkKICAgICAg
ICByZ2IgPSBkZWNvZGUocCwgaGFsZj1UcnVlKQogICAgICAgIHByZXYgPSBvcy5wYXRoLmpvaW4od29yaywgInByZXZpZXdfcyUw
MmQuanBnIiAlIGlkeCkKICAgICAgICBrayA9IHdyaXRlX2pwZWcocmdiLCBwcmV2LCAxODAwKQogICAgICAgIHNjYWxlID0gKHJn
Yi5zaGFwZVsxXSAvLyBraykgLyBmbG9hdChXKQogICAgICAgIGRlbCByZ2IKICAgICAgICBpbnZpZXcgPSBzdW0obGVuKGwpIGZv
ciBsIGluIHByb2plY3RfcmluZ3MocmluZ3NfY2FtLCBMLCBXLCBIKSkKICAgICAgICBpZiBpbnZpZXcgPT0gMDoKICAgICAgICAg
ICAgY2hlY2soIiVzOiB0aGUgYm91bmRhcnkgaXNuJ3QgaW4gdGhpcyBzdGlsbCdzIHZpZXcuIiAlIHBbIm5hbWUiXSkKICAgICAg
ICByaW5nX2ZpbGUgPSBvcy5wYXRoLmpvaW4od29yaywgInJpbmdzX3MlMDJkLmJpbiIgJSBpZHgpCiAgICAgICAgd3JpdGVfcmlu
Z3MocmluZ19maWxlLCByaW5nc19jYW0pCiAgICAgICAgbWV0aG9kID0gIiVzIENhbWVyYSBhbmdsZXM6IGZyYW1lICVkIG9mICVz
ICglcykuIiAlIChpbmZvWyJtZXRob2QiXSwgZnIsIHZbIm5hbWUiXSwgdlsidGVsZW1ldHJ5X3NvdXJjZSJdKQogICAgICAgIHNl
c3Npb25bInBob3RvcyJdLmFwcGVuZCh7CiAgICAgICAgICAgICJraW5kIjogInBob3RvIiwgIm5hbWUiOiBwWyJuYW1lIl0sICJm
aWxlIjogcFsiZmlsZSJdLCAiZXh0IjogcFsiZXh0Il0sICJXIjogVywgIkgiOiBILAogICAgICAgICAgICAiY3JvcF9vcmlnaW4i
OiBwWyJjcm9wX29yaWdpbiJdLCAib3JpZW50YXRpb24iOiBwWyJvcmllbnRhdGlvbiJdLAogICAgICAgICAgICAibGVucyI6IEws
ICJybGltIjogMy4wLCAicHJldmlldyI6IHByZXYsICJwcmV2aWV3X3NjYWxlIjogc2NhbGUsICJyaW5ncyI6IHJpbmdfZmlsZSwK
ICAgICAgICAgICAgIm1ldGhvZCI6IG1ldGhvZCwgImxhdCI6IGZsb2F0KHRrWyJsYXQiXVtmcl0pLCAibG9uIjogZmxvYXQodGtb
ImxvbiJdW2ZyXSksICJ5YXciOiBmbG9hdCh0a1sieWF3Il1bZnJdKSwKICAgICAgICAgICAgInBpdGNoIjogZmxvYXQodGtbInBp
dGNoIl1bZnJdKSwgInJvbGwiOiBmbG9hdCh0a1sicm9sbCJdW2ZyXSksICJtYWtlIjogcFsibWFrZSJdLCAibW9kZWwiOiBwWyJt
b2RlbCJdIG9yIHZbIm1vZGVsIl0sCiAgICAgICAgICAgICJkYXRldGltZSI6IHBbImRhdGV0aW1lIl0gb3IgdlsiZGF0ZXRpbWUi
XSwgImFic19hbHQiOiBmbG9hdCh0a1siYWJzX2FsdCJdW2ZyXSksCiAgICAgICAgICAgICJoZWlnaHRfYWJvdmVfZ3JvdW5kIjog
aW5mb1siaGFnIl0sICJpbl92aWV3IjogaW52aWV3ID4gMCwKICAgICAgICAgICAgInN0aWxsX29mIjogeyJ2aWRlbyI6IHZbImZp
bGUiXSwgImZyYW1lIjogZnJ9fSkKICAgICAgICBzYXkoIiAgJXM6IGZyb20gJXMgYXQgZnJhbWUgJWQgKCUuMmYgcyksIGxvb2tp
bmcgJS4wZiBkZWcgZG93biwgaGVhZGluZyAlLjBmIGRlZy4gJXMiICUgKAogICAgICAgICAgICBwWyJuYW1lIl0sIHZbIm5hbWUi
XSwgZnIsIGZyIC8gdlsiZnBzIl0sIC1mbG9hdCh0a1sicGl0Y2giXVtmcl0pLCBmbG9hdCh0a1sieWF3Il1bZnJdKSAlIDM2MCwg
aW5mb1sibWV0aG9kIl0pKQogICAgICAgIGZvciBuIGluIHZbImNoZWNrcyJdW25jaGs6XToKICAgICAgICAgICAgY2hlY2soIiVz
OiAlcyIgJSAocFsibmFtZSJdLCBuKSkKICAgIHdpdGggb3Blbihvcy5wYXRoLmpvaW4od29yaywgInNlc3Npb24uanNvbiIpLCAi
dyIpIGFzIGY6CiAgICAgICAganNvbi5kdW1wKHNlc3Npb24sIGYsIGluZGVudD0xKQogICAgc2F5KCJPVVRQVVQ6ICIgKyB3b3Jr
KQogICAgbnYgPSBzdW0oMSBmb3IgcGggaW4gc2Vzc2lvblsicGhvdG9zIl0gaWYgcGguZ2V0KCJraW5kIikgPT0gInZpZGVvIikK
ICAgIG5waCA9IGxlbihzZXNzaW9uWyJwaG90b3MiXSkgLSBudgogICAgaWYgbm90IHNlc3Npb25bInBob3RvcyJdOgogICAgICAg
IHJhaXNlIFN0b3AoIk5vbmUgb2YgdGhlIHBob3RvcyBvciB2aWRlb3MgY291bGQgYmUgcGxhY2VkOyB0aGUgcmVhc29ucyBhcmUg
bGlzdGVkIGFib3ZlLiIpCiAgICB3aGF0ID0gIiBhbmQgIi5qb2luKHggZm9yIHggaW4gKCIlZCBwaG90byVzIiAlIChucGgsICIi
IGlmIG5waCA9PSAxIGVsc2UgInMiKSBpZiBucGggZWxzZSAiIiwKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAg
IiVkIHZpZGVvJXMiICUgKG52LCAiIiBpZiBudiA9PSAxIGVsc2UgInMiKSBpZiBudiBlbHNlICIiKSBpZiB4KQogICAgc2F5KCJE
b25lOiBwbGFjZWQgdGhlIGJvdW5kYXJ5IG9uICVzIGluICUuMGYgcyIgJSAod2hhdCwgdGltZS50aW1lKCkgLSB0MCkpCgoKU1RJ
TExfRlJBTUUgPSAocmUuY29tcGlsZShyIig/Ol58W15hLXowLTldKSg/OmZ8ZnJ8ZnJhbWUpWyBfIy1dKihcZCspKD8hWzAtOV0p
IiksCiAgICAgICAgICAgICAgIHJlLmNvbXBpbGUociJeWyBfIy1dKihcZCspWyBfLV0qJCIpKQoKCmRlZiBzdGlsbF9mcmFtZShy
ZXN0KToKICAgICIiIkZyYW1lIG51bWJlciBpbiB3aGF0IGZvbGxvd3MgdGhlIHZpZGVvJ3MgbmFtZSBpbiBhIHN0aWxsJ3MgbmFt
ZSAoIl9mMjEwIiwgIiBmMjEwIiwgIl9mcmFtZV8yMTAiLCAiXzAyMTAiKS4iIiIKICAgIGZvciByeCBpbiBTVElMTF9GUkFNRToK
ICAgICAgICBtID0gcnguc2VhcmNoKHJlc3QpCiAgICAgICAgaWYgbToKICAgICAgICAgICAgcmV0dXJuIGludChtLmdyb3VwKDEp
KQogICAgcmV0dXJuIE5vbmUKCgpkZWYgbWF0Y2hfc3RpbGxzKHN0aWxscywgZGlycywgdmlkZW9zLCBwaG90b3MsIGRyb3ApOgog
ICAgIiIiRm9yIGVhY2ggc3RpbGwgKEdQUyBidXQgbm8gY2FtZXJhIGFuZ2xlcyksIHRoZSB2aWRlbyBpdCBjYW1lIGZyb20gKHNh
bWUgbmFtZSArIGZyYW1lIG51bWJlcikgYW5kIHRoZSBmcmFtZS4KICAgIFRoZSB2aWRlbydzIGZsaWdodCBkYXRhIGdpdmVzIHRo
ZSBjYW1lcmEncyBwb3NpdGlvbiBhbmQgYW5nbGVzIGF0IHRoYXQgZnJhbWUuIiIiCiAgICBpZiBub3Qgc3RpbGxzOgogICAgICAg
IHJldHVybiBbXQogICAgY2FuZHMgPSBbXQogICAgZm9yIGQgaW4gZGlyczoKICAgICAgICBmb3IgZiBpbiBfbWVkaWFfZmlsZXMo
ZCwgVklERU9fRVhUKToKICAgICAgICAgICAgaWYgb3MucGF0aC5ub3JtY2FzZShvcy5wYXRoLmFic3BhdGgoZikpIG5vdCBpbiBb
b3MucGF0aC5ub3JtY2FzZShvcy5wYXRoLmFic3BhdGgoYykpIGZvciBjIGluIGNhbmRzXToKICAgICAgICAgICAgICAgIGNhbmRz
LmFwcGVuZChmKQogICAgaGF2ZSA9IHtvcy5wYXRoLm5vcm1jYXNlKG9zLnBhdGguYWJzcGF0aCh2WyJmaWxlIl0pKTogdiBmb3Ig
diBpbiB2aWRlb3N9CiAgICBiYWQgPSB7fQogICAgb3V0ID0gW10KICAgIHN0ZXAoIk1hdGNoaW5nICVkIHN0aWxsJXMgdG8gdGhl
IHZpZGVvJXMgdGhleSBjYW1lIGZyb20iICUgKGxlbihzdGlsbHMpLCAiIiBpZiBsZW4oc3RpbGxzKSA9PSAxIGVsc2UgInMiLAog
ICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAiIiBpZiBsZW4oc3Rp
bGxzKSA9PSAxIGVsc2UgInMiKSkKICAgIGZvciBwIGluIHN0aWxsczoKICAgICAgICBzdCA9IG9zLnBhdGguc3BsaXRleHQocFsi
bmFtZSJdKVswXS5sb3dlcigpCiAgICAgICAgYmVzdCA9IE5vbmUKICAgICAgICBmb3IgYyBpbiBjYW5kczoKICAgICAgICAgICAg
dnMgPSBvcy5wYXRoLnNwbGl0ZXh0KG9zLnBhdGguYmFzZW5hbWUoYykpWzBdLmxvd2VyKCkKICAgICAgICAgICAgaSA9IHN0LmZp
bmQodnMpCiAgICAgICAgICAgIGlmIGkgPj0gMCBhbmQgKGJlc3QgaXMgTm9uZSBvciBsZW4odnMpID4gbGVuKGJlc3RbMV0pKToK
ICAgICAgICAgICAgICAgIGJlc3QgPSAoYywgdnMsIHN0W2kgKyBsZW4odnMpOl0pCiAgICAgICAgaWYgYmVzdCBpcyBOb25lOgog
ICAgICAgICAgICBkcm9wKHBbImZpbGUiXSwgIml0IGhhcyB0aGUgR1BTIHBvc2l0aW9uIGJ1dCBub3QgdGhlIGNhbWVyYSdzIGhl
YWRpbmcgYW5kIHRpbHQgKGEgc3RpbGwgdGFrZW4gZnJvbSBhIHZpZGVvPyksICIKICAgICAgICAgICAgICAgICAgICAgICAgICAg
ICJhbmQgbm8gdmlkZW8gaW4gJXMgaGFzIGEgbmFtZSB0aGF0IG1hdGNoZXMgaXQsIHNvIHRoZSBhbmdsZXMgY2FuJ3QgYmUgbG9v
a2VkIHVwLiBLZWVwIHRoZSAiCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAic3RpbGwncyBuYW1lIHN0YXJ0aW5nIHdpdGgg
dGhlIHZpZGVvJ3MgbmFtZSwgb3IgdGFrZSB0aGUgc3RpbGwgZnJvbSB0aGUgbWFya2VkIF9QYXJjZWwgdmlkZW8uIgogICAgICAg
ICAgICAgICAgICUgIiBvciAiLmpvaW4oZGlycykpCiAgICAgICAgICAgIGNvbnRpbnVlCiAgICAgICAgYywgdnMsIHJlc3QgPSBi
ZXN0CiAgICAgICAgaWYgInBhcmNlbCIgaW4gcmVzdDoKICAgICAgICAgICAgZHJvcChwWyJmaWxlIl0sICJpdCBsb29rcyBsaWtl
IGEgc3RpbGwgZnJvbSB0aGUgbWFya2VkIF9QYXJjZWwgY29weSBvZiAlcywgc28gaXQgYWxyZWFkeSBoYXMgdGhlIGxpbmUuIgog
ICAgICAgICAgICAgICAgICUgb3MucGF0aC5iYXNlbmFtZShjKSkKICAgICAgICAgICAgY29udGludWUKICAgICAgICBmciA9IHN0
aWxsX2ZyYW1lKHJlc3QpCiAgICAgICAgaWYgZnIgaXMgTm9uZToKICAgICAgICAgICAgZHJvcChwWyJmaWxlIl0sICJpdCBtYXRj
aGVzICVzIGJ1dCBpdHMgbmFtZSBoYXMgbm8gZnJhbWUgbnVtYmVyIChsaWtlIGYyMTApLCBzbyB0aGUgY2FtZXJhIGFuZ2xlcyBj
YW4ndCBiZSAiCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAibG9va2VkIHVwLiIgJSBvcy5wYXRoLmJhc2VuYW1lKGMpKQog
ICAgICAgICAgICBjb250aW51ZQogICAgICAgIGtleSA9IG9zLnBhdGgubm9ybWNhc2Uob3MucGF0aC5hYnNwYXRoKGMpKQogICAg
ICAgIHYgPSBoYXZlLmdldChrZXkpCiAgICAgICAgaWYgdiBpcyBOb25lIGFuZCBrZXkgbm90IGluIGJhZDoKICAgICAgICAgICAg
dHJ5OgogICAgICAgICAgICAgICAgdiA9IHJlYWRfdmlkZW8oYywgcGhvdG9zKQogICAgICAgICAgICAgICAgaGF2ZVtrZXldID0g
dgogICAgICAgICAgICBleGNlcHQgU3RvcCBhcyBleDoKICAgICAgICAgICAgICAgIGJhZFtrZXldID0gc3RyKGV4KQogICAgICAg
ICAgICBleGNlcHQgRXhjZXB0aW9uIGFzIGV4OgogICAgICAgICAgICAgICAgYmFkW2tleV0gPSAiJXMgY291bGRuJ3QgYmUgcmVh
ZCAoJXMpLiIgJSAob3MucGF0aC5iYXNlbmFtZShjKSwgZXgpCiAgICAgICAgaWYgdiBpcyBOb25lOgogICAgICAgICAgICBkcm9w
KHBbImZpbGUiXSwgIml0cyB2aWRlbyBjYW4ndCBnaXZlIHRoZSBjYW1lcmEgYW5nbGVzOiAlcyIgJSBiYWRba2V5XSkKICAgICAg
ICAgICAgY29udGludWUKICAgICAgICBpZiBmciA+PSB2WyJmcmFtZXMiXToKICAgICAgICAgICAgZHJvcChwWyJmaWxlIl0sICJp
dHMgbmFtZSBzYXlzIGZyYW1lICVkLCBidXQgJXMgaGFzIG9ubHkgJWQgZnJhbWVzLiIgJSAoZnIsIHZbIm5hbWUiXSwgdlsiZnJh
bWVzIl0pKQogICAgICAgICAgICBjb250aW51ZQogICAgICAgIHNheSgiICAlczogZnJhbWUgJWQgb2YgJXMiICUgKHBbIm5hbWUi
XSwgZnIsIHZbIm5hbWUiXSkpCiAgICAgICAgb3V0LmFwcGVuZCgocCwgdiwgZnIpKQogICAgcmV0dXJuIG91dAoKCmRlZiBwbGFj
ZV9waG90byhwLCByaW5nc19sbCwgZGVtcyk6CiAgICAiIiJSaW5ncyBpbiBjYW1lcmEgZnJhbWUgKG1ldHJlcykgcGx1cyBob3cg
aGVpZ2h0cyB3ZXJlIHNldC4iIiIKICAgIGNoZWNrcyA9IFtdCiAgICBsYXQwLCBsb24wID0gcFsibGF0Il0sIHBbImxvbiJdCiAg
ICB6X2NhbSA9IE5vbmUgICMgY2FtZXJhIGhlaWdodCBpbiB0aGUgREVNJ3MgdGVybXMKICAgIG1ldGhvZCA9ICIiCiAgICBkZW0g
PSBOb25lCiAgICBscmZfb2sgPSAocFsibHJmX2Fic2FsdCJdIGlzIG5vdCBOb25lIGFuZCBwWyJhYnNfYWx0Il0gaXMgbm90IE5v
bmUgYW5kIHBbImxyZl9sYXQiXSBhbmQgcFsibHJmX2xvbiJdCiAgICAgICAgICAgICAgYW5kIChwWyJscmZfZGlzdCJdIG9yIDAp
ID4gMSBhbmQgc3RyKHBbImxyZl9zdGF0dXMiXSkubG93ZXIoKSBub3QgaW4gKCJpbnZhbGlkIiwgImVycm9yIiwgImFibm9ybWFs
IiwgIjAiKSkKICAgIGhhZyA9IE5vbmUKICAgIGlmIGxyZl9vazoKICAgICAgICBkcm9wID0gcFsiYWJzX2FsdCJdIC0gcFsibHJm
X2Fic2FsdCJdICAjIGNhbWVyYSBhYm92ZSB0aGUgbGFzZXIgdGFyZ2V0LCBzYW1lIGRhdHVtLCBzbyBkYXR1bS1mcmVlCiAgICAg
ICAgZm9yIGQgaW4gZGVtczoKICAgICAgICAgICAgenQgPSBkLnNhbXBsZShwWyJscmZfbG9uIl0sIHBbImxyZl9sYXQiXSlbMF0K
ICAgICAgICAgICAgaWYgbnAuaXNmaW5pdGUoenQpOgogICAgICAgICAgICAgICAgZGVtLCB6X2NhbSA9IGQsIHp0ICsgZHJvcAog
ICAgICAgICAgICAgICAgbWV0aG9kID0gIkhlaWdodHM6IGxhc2VyIHJhbmdlICsgJXMuIiAlIGQubGFiZWwKICAgICAgICAgICAg
ICAgIGJyZWFrCiAgICAgICAgaWYgZGVtIGlzIE5vbmU6CiAgICAgICAgICAgIHpfY2FtID0gZHJvcCAgIyBmbGF0IGdyb3VuZCBh
dCB0aGUgbGFzZXIgdGFyZ2V0CiAgICAgICAgICAgIG1ldGhvZCA9ICJIZWlnaHRzOiBsYXNlciByYW5nZSwgZmxhdCBncm91bmQg
KG5vIGdyb3VuZCBoZWlnaHRzIGF0IHRoZSB0YXJnZXQpLiIKICAgIGVsc2U6CiAgICAgICAgZm9yIGQgaW4gZGVtczoKICAgICAg
ICAgICAgemcgPSBkLnNhbXBsZShsb24wLCBsYXQwKVswXQogICAgICAgICAgICBpZiBucC5pc2Zpbml0ZSh6ZykgYW5kIHBbInJl
bF9hbHQiXSBpcyBub3QgTm9uZToKICAgICAgICAgICAgICAgIGRlbSwgel9jYW0gPSBkLCB6ZyArIHBbInJlbF9hbHQiXQogICAg
ICAgICAgICAgICAgbWV0aG9kID0gIkhlaWdodHM6IHRha2VvZmYgaGVpZ2h0ICsgJXMgKG5vIGxhc2VyIHJhbmdlKS4iICUgZC5s
YWJlbAogICAgICAgICAgICAgICAgY2hlY2tzLmFwcGVuZCgibm8gbGFzZXIgcmFuZ2UgaW4gdGhpcyBwaG90bywgc28gdGhlIGRy
b25lJ3MgaGVpZ2h0IGlzIHRha2VuIGZyb20gdGFrZW9mZjsgIgogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAiaWYgeW91
IHRvb2sgb2ZmIG11Y2ggaGlnaGVyIG9yIGxvd2VyIHRoYW4gdGhlIGdyb3VuZCB1bmRlciB0aGlzIHBob3RvLCBudWRnZSB0aGUg
bGluZS4iKQogICAgICAgICAgICAgICAgYnJlYWsKICAgICAgICBpZiBkZW0gaXMgTm9uZToKICAgICAgICAgICAgel9jYW0gPSBw
WyJyZWxfYWx0Il0gaWYgcFsicmVsX2FsdCJdIGlzIG5vdCBOb25lIGVsc2UgMTAwLjAKICAgICAgICAgICAgbWV0aG9kID0gIkhl
aWdodHM6IHRha2VvZmYgaGVpZ2h0LCBmbGF0IGdyb3VuZC4iCiAgICAgICAgICAgIGNoZWNrcy5hcHBlbmQoIm5vIGxhc2VyIHJh
bmdlIGFuZCBubyBncm91bmQgaGVpZ2h0czogdGhlIGxpbmUgYXNzdW1lcyBmbGF0IGdyb3VuZCBhdCB0YWtlb2ZmIGxldmVsLiIp
CgogICAgcmluZ3NfY2FtID0gW10KICAgIG1pc3MgPSAwCiAgICB0b3QgPSAwCiAgICBmb3IgciBpbiByaW5nc19sbDoKICAgICAg
ICBpZiBkZW0gaXMgbm90IE5vbmU6CiAgICAgICAgICAgIHogPSBkZW0uc2FtcGxlKHJbOiwgMF0sIHJbOiwgMV0pCiAgICAgICAg
ICAgIGJhZCA9IH5ucC5pc2Zpbml0ZSh6KQogICAgICAgICAgICBtaXNzICs9IGludChiYWQuc3VtKCkpCiAgICAgICAgICAgIGZp
bGwgPSAoel9jYW0gLSAocFsiYWJzX2FsdCJdIC0gcFsibHJmX2Fic2FsdCJdKSkgaWYgbHJmX29rIGVsc2UgKHpfY2FtIC0gKHBb
InJlbF9hbHQiXSBvciAwKSkKICAgICAgICAgICAgeltiYWRdID0gZmlsbAogICAgICAgICAgICBocmVsID0geiAtIHpfY2FtCiAg
ICAgICAgZWxzZToKICAgICAgICAgICAgaHJlbCA9IG5wLmZ1bGwobGVuKHIpLCAtel9jYW0pCiAgICAgICAgdG90ICs9IGxlbihy
KQogICAgICAgIG5lZCA9IG5lZF9mcm9tKGxhdDAsIGxvbjAsIHJbOiwgMV0sIHJbOiwgMF0sIGhyZWwpCiAgICAgICAgcmluZ3Nf
Y2FtLmFwcGVuZChuZWRfdG9fY2FtKG5lZCwgcFsieWF3Il0sIHBbInBpdGNoIl0sIHBbInJvbGwiXSkpCiAgICBpZiBtaXNzIGFu
ZCB0b3Q6CiAgICAgICAgY2hlY2tzLmFwcGVuZCgiJWQlJSBvZiB0aGUgYm91bmRhcnkgaGFkIG5vIGdyb3VuZCBoZWlnaHQgKHNl
dCBsZXZlbCB3aXRoIHRoZSB0YXJnZXQpLiIgJSByb3VuZCgxMDAuMCAqIG1pc3MgLyB0b3QpKQogICAgaWYgZGVtIGlzIG5vdCBO
b25lOgogICAgICAgIHpnID0gZGVtLnNhbXBsZShsb24wLCBsYXQwKVswXQogICAgICAgIGhhZyA9ICh6X2NhbSAtIHpnKSBpZiBu
cC5pc2Zpbml0ZSh6ZykgZWxzZSBOb25lCiAgICBlbGlmIGxyZl9vazoKICAgICAgICBoYWcgPSBwWyJhYnNfYWx0Il0gLSBwWyJs
cmZfYWJzYWx0Il0KICAgIGVsc2U6CiAgICAgICAgaGFnID0gcFsicmVsX2FsdCJdCiAgICByZXR1cm4geyJyaW5nc19jYW0iOiBy
aW5nc19jYW0sICJtZXRob2QiOiBtZXRob2QsICJjaGVja3MiOiBjaGVja3MsICJoYWciOiBoYWd9CgoKZGVmIHdyaXRlX3Jpbmdz
KHBhdGgsIHJpbmdzKToKICAgICIiIkNhbWVyYS1mcmFtZSByaW5ncyBmb3IgdGhlIGNoZWNrIHdpbmRvdzogaW50MzIgY291bnQs
IHRoZW4gcGVyIHJpbmcgaW50MzIgbiArIG4qMyBmbG9hdDY0IChsaXR0bGUtZW5kaWFuKS4iIiIKICAgIHdpdGggb3BlbihwYXRo
LCAid2IiKSBhcyBmOgogICAgICAgIGYud3JpdGUoc3RydWN0LnBhY2soIjxpIiwgbGVuKHJpbmdzKSkpCiAgICAgICAgZm9yIHIg
aW4gcmluZ3M6CiAgICAgICAgICAgIHIgPSBucC5hc2NvbnRpZ3VvdXNhcnJheShyLCBkdHlwZT0iPGY4IikKICAgICAgICAgICAg
Zi53cml0ZShzdHJ1Y3QucGFjaygiPGkiLCBsZW4ocikpKQogICAgICAgICAgICBmLndyaXRlKHIudG9ieXRlcygpKQoKCmRlZiBy
ZWFkX3JpbmdzKHBhdGgpOgogICAgb3V0ID0gW10KICAgIHdpdGggb3BlbihwYXRoLCAicmIiKSBhcyBmOgogICAgICAgIG4gPSBz
dHJ1Y3QudW5wYWNrKCI8aSIsIGYucmVhZCg0KSlbMF0KICAgICAgICBmb3IgXyBpbiByYW5nZShuKToKICAgICAgICAgICAgayA9
IHN0cnVjdC51bnBhY2soIjxpIiwgZi5yZWFkKDQpKVswXQogICAgICAgICAgICBvdXQuYXBwZW5kKG5wLmZyb21idWZmZXIoZi5y
ZWFkKDI0ICogayksIGR0eXBlPSI8ZjgiKS5yZXNoYXBlKGssIDMpLmNvcHkoKSkKICAgIHJldHVybiBvdXQKCgojID09PT09PT09
PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09IHJlbmRlcgpkZWYg
aGV4X3JnYjE2KGgpOgogICAgaCA9IGguc3RyaXAoKS5sc3RyaXAoIiMiKQogICAgcmV0dXJuIFtpbnQoaFtpOmkgKyAyXSwgMTYp
ICogMjU3IGZvciBpIGluICgwLCAyLCA0KV0KCgpkZWYgbGluZV9hbHBoYShsaW5lcywgVywgSCwgd2lkdGgpOgogICAgIiIiQW50
aS1hbGlhc2VkIGNvdmVyYWdlICgwLi4xLCBmbG9hdDMyIEggeCBXKSBvZiB0aGUgbGluZXMgYXQgdGhlIGdpdmVuIHdpZHRoLCBk
cmF3biBhdCAyeCBhbmQgYXZlcmFnZWQuIiIiCiAgICBTID0gMgogICAgbWFzayA9IG5wLnplcm9zKChILCBXKSwgbnAuZmxvYXQz
MikKICAgIGlmIG5vdCBsaW5lczoKICAgICAgICByZXR1cm4gbWFzawogICAgbWwgPSBvZ3IuR2VvbWV0cnkob2dyLndrYk11bHRp
TGluZVN0cmluZykKICAgIGZvciBsbiBpbiBsaW5lczoKICAgICAgICBnID0gb2dyLkdlb21ldHJ5KG9nci53a2JMaW5lU3RyaW5n
KQogICAgICAgIGZvciB1LCB2IGluIGxuOgogICAgICAgICAgICBnLkFkZFBvaW50XzJEKHUsIHYpCiAgICAgICAgbWwuQWRkR2Vv
bWV0cnkoZykKICAgIHBvbHkgPSBtbC5CdWZmZXIod2lkdGggLyAyLjAsIDYpCiAgICAjIHdvcmsgaW4gc3RyaXBzIHNvIG1lbW9y
eSBzdGF5cyBzbWFsbCBvbiAyMCBNUCBwaG90b3MKICAgIFRJTEUgPSAxMDI0CiAgICBkcnYgPSBnZGFsLkdldERyaXZlckJ5TmFt
ZSgiTUVNIikKICAgIG9kcnYgPSBvZ3IuR2V0RHJpdmVyQnlOYW1lKCJNZW1vcnkiKQogICAgZm9yIHkwIGluIHJhbmdlKDAsIEgs
IFRJTEUpOgogICAgICAgIGggPSBtaW4oVElMRSwgSCAtIHkwKQogICAgICAgIGVudiA9IG9nci5DcmVhdGVHZW9tZXRyeUZyb21X
a3QoIlBPTFlHT04oKCVkICVkLCVkICVkLCVkICVkLCVkICVkLCVkICVkKSkiICUgKAogICAgICAgICAgICAtMSwgeTAgLSAxLCBX
ICsgMSwgeTAgLSAxLCBXICsgMSwgeTAgKyBoICsgMSwgLTEsIHkwICsgaCArIDEsIC0xLCB5MCAtIDEpKQogICAgICAgIGlmIG5v
dCBwb2x5LkludGVyc2VjdHMoZW52KToKICAgICAgICAgICAgY29udGludWUKICAgICAgICBwYXJ0ID0gcG9seS5JbnRlcnNlY3Rp
b24oZW52KQogICAgICAgIGlmIHBhcnQgaXMgTm9uZSBvciBwYXJ0LklzRW1wdHkoKToKICAgICAgICAgICAgY29udGludWUKICAg
ICAgICBkcyA9IGRydi5DcmVhdGUoIiIsIFcgKiBTLCBoICogUywgMSwgZ2RhbC5HRFRfQnl0ZSkKICAgICAgICBkcy5TZXRHZW9U
cmFuc2Zvcm0oKC0wLjUsIDEuMCAvIFMsIDAsIHkwIC0gMC41LCAwLCAxLjAgLyBTKSkgICMgcGl4ZWwgY2VudHJlcyBhdCB3aG9s
ZSBudW1iZXJzLCBhcyB0aGUgbGVucyBtYXRocyB1c2VzCiAgICAgICAgdmRzID0gb2Rydi5DcmVhdGVEYXRhU291cmNlKCJtIikK
ICAgICAgICBseXIgPSB2ZHMuQ3JlYXRlTGF5ZXIoImwiKQogICAgICAgIGYgPSBvZ3IuRmVhdHVyZShseXIuR2V0TGF5ZXJEZWZu
KCkpCiAgICAgICAgZi5TZXRHZW9tZXRyeShwYXJ0KQogICAgICAgIGx5ci5DcmVhdGVGZWF0dXJlKGYpCiAgICAgICAgZ2RhbC5S
YXN0ZXJpemVMYXllcihkcywgWzFdLCBseXIsIGJ1cm5fdmFsdWVzPVsyNTVdKQogICAgICAgIG0gPSBkcy5HZXRSYXN0ZXJCYW5k
KDEpLlJlYWRBc0FycmF5KCkuYXN0eXBlKG5wLmZsb2F0MzIpIC8gMjU1LjAKICAgICAgICBtYXNrW3kwOnkwICsgaF0gPSBtLnJl
c2hhcGUoaCwgUywgVywgUykubWVhbihheGlzPSgxLCAzKSkKICAgICAgICBkcyA9IE5vbmUKICAgICAgICB2ZHMgPSBOb25lCiAg
ICByZXR1cm4gbWFzawoKCmRlZiB4bWxfZXNjYXBlKHMpOgogICAgcmV0dXJuIHN0cihzKS5yZXBsYWNlKCImIiwgIiZhbXA7Iiku
cmVwbGFjZSgiPCIsICImbHQ7IikucmVwbGFjZSgiPiIsICImZ3Q7IikucmVwbGFjZSgnIicsICImcXVvdDsiKQoKCmRlZiBidWls
ZF94bXAocGgsIHNyY194bXBfdmFscyk6CiAgICAiIiJYTVAgcGFja2V0IGZvciB0aGUgVElGRjogY2FwdHVyZSB0aW1lLCBjYW1l
cmEsIEdQUyAoc28gTGlnaHRyb29tIHNvcnRzIGFuZCBtYXBzIGl0KSBwbHVzIHRoZSBESkkgZHJvbmUgZmllbGRzLiIiIgogICAg
YXR0cnMgPSBbXQogICAgZHQgPSBwaC5nZXQoImRhdGV0aW1lIikgb3IgIiIKICAgIG0gPSByZS5tYXRjaChyIihcZHs0fSk6KFxk
ezJ9KTooXGR7Mn0pIChcZHsyfSk6KFxkezJ9KTooXGR7Mn0pIiwgZHQpCiAgICBpZiBtOgogICAgICAgIGlzbyA9ICIlcy0lcy0l
c1QlczolczolcyIgJSBtLmdyb3VwcygpCiAgICAgICAgYXR0cnMgKz0gWydleGlmOkRhdGVUaW1lT3JpZ2luYWw9IiVzIicgJSBp
c28sICd4bXA6Q3JlYXRlRGF0ZT0iJXMiJyAlIGlzb10KICAgIGlmIHBoLmdldCgibWFrZSIpOgogICAgICAgIGF0dHJzLmFwcGVu
ZCgndGlmZjpNYWtlPSIlcyInICUgeG1sX2VzY2FwZShwaFsibWFrZSJdKSkKICAgIGlmIHBoLmdldCgibW9kZWwiKToKICAgICAg
ICBhdHRycy5hcHBlbmQoJ3RpZmY6TW9kZWw9IiVzIicgJSB4bWxfZXNjYXBlKHBoWyJtb2RlbCJdKSkKCiAgICBkZWYgZG0odiwg
cG9zLCBuZWcpOgogICAgICAgIGEgPSBhYnModikKICAgICAgICBkID0gaW50KGEpCiAgICAgICAgcmV0dXJuICIlZCwlLjZmJXMi
ICUgKGQsIChhIC0gZCkgKiA2MCwgcG9zIGlmIHYgPj0gMCBlbHNlIG5lZykKICAgIGlmIHBoLmdldCgibGF0IikgaXMgbm90IE5v
bmU6CiAgICAgICAgYXR0cnMuYXBwZW5kKCdleGlmOkdQU0xhdGl0dWRlPSIlcyInICUgZG0ocGhbImxhdCJdLCAiTiIsICJTIikp
CiAgICAgICAgYXR0cnMuYXBwZW5kKCdleGlmOkdQU0xvbmdpdHVkZT0iJXMiJyAlIGRtKHBoWyJsb24iXSwgIkUiLCAiVyIpKQog
ICAgaWYgcGguZ2V0KCJhYnNfYWx0IikgaXMgbm90IE5vbmU6CiAgICAgICAgYXR0cnMuYXBwZW5kKCdleGlmOkdQU0FsdGl0dWRl
UmVmPSIwIicpCiAgICAgICAgYXR0cnMuYXBwZW5kKCdleGlmOkdQU0FsdGl0dWRlPSIlZC8xMDAiJyAlIGludChyb3VuZChhYnMo
cGhbImFic19hbHQiXSkgKiAxMDApKSkKICAgIGF0dHJzLmFwcGVuZCgneG1wOkNyZWF0b3JUb29sPSJOb3ZhayBQYXJjZWwgT3Zl
cmxheSAlcyInICUgX192ZXJzaW9uX18pCiAgICBhdHRycy5hcHBlbmQoJ2RjOmRlc2NyaXB0aW9uPSJQYXJjZWwgYm91bmRhcnkg
ZHJhd24gYnkgTm92YWsgR2Vvc3BhdGlhbCBTb2x1dGlvbnMiJykKICAgIGRqaSA9IFtdCiAgICBmb3IgaywgdiBpbiBzcmNfeG1w
X3ZhbHMuaXRlbXMoKToKICAgICAgICBpZiBrIGluICgiR3BzTGF0aXR1ZGUiLCAiR3BzTG9uZ2l0dWRlIiwgIkdwc0xvbmd0aXR1
ZGUiLCAiQWJzb2x1dGVBbHRpdHVkZSIsICJSZWxhdGl2ZUFsdGl0dWRlIiwgIkdpbWJhbFJvbGxEZWdyZWUiLAogICAgICAgICAg
ICAgICAgICJHaW1iYWxZYXdEZWdyZWUiLCAiR2ltYmFsUGl0Y2hEZWdyZWUiLCAiRmxpZ2h0Um9sbERlZ3JlZSIsICJGbGlnaHRZ
YXdEZWdyZWUiLCAiRmxpZ2h0UGl0Y2hEZWdyZWUiLAogICAgICAgICAgICAgICAgICJSdGtGbGFnIiwgIkxSRlRhcmdldERpc3Rh
bmNlIiwgIkxSRlRhcmdldExvbiIsICJMUkZUYXJnZXRMYXQiLCAiTFJGVGFyZ2V0QWJzQWx0IiwgIkRld2FycERhdGEiLAogICAg
ICAgICAgICAgICAgICJDYWxpYnJhdGVkRm9jYWxMZW5ndGgiLCAiQ2FsaWJyYXRlZE9wdGljYWxDZW50ZXJYIiwgIkNhbGlicmF0
ZWRPcHRpY2FsQ2VudGVyWSIsICJDYXB0dXJlVVVJRCIpOgogICAgICAgICAgICBkamkuYXBwZW5kKCdkcm9uZS1kamk6JXM9IiVz
IicgJSAoaywgeG1sX2VzY2FwZSh2KSkpCiAgICByZXR1cm4gKCc8P3hwYWNrZXQgYmVnaW49Ilx1ZmVmZiIgaWQ9Ilc1TTBNcENl
aGlIenJlU3pOVGN6a2M5ZCI/PlxuJwogICAgICAgICAgICAnPHg6eG1wbWV0YSB4bWxuczp4PSJhZG9iZTpuczptZXRhLyI+XG4g
PHJkZjpSREYgeG1sbnM6cmRmPSJodHRwOi8vd3d3LnczLm9yZy8xOTk5LzAyLzIyLXJkZi1zeW50YXgtbnMjIj5cbicKICAgICAg
ICAgICAgJyAgPHJkZjpEZXNjcmlwdGlvbiByZGY6YWJvdXQ9IiJcbicKICAgICAgICAgICAgJyAgICB4bWxuczpleGlmPSJodHRw
Oi8vbnMuYWRvYmUuY29tL2V4aWYvMS4wLyIgeG1sbnM6dGlmZj0iaHR0cDovL25zLmFkb2JlLmNvbS90aWZmLzEuMC8iXG4nCiAg
ICAgICAgICAgICcgICAgeG1sbnM6eG1wPSJodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvIiB4bWxuczpkYz0iaHR0cDovL3B1
cmwub3JnL2RjL2VsZW1lbnRzLzEuMS8iXG4nCiAgICAgICAgICAgICcgICAgeG1sbnM6ZHJvbmUtZGppPSJodHRwOi8vd3d3LmRq
aS5jb20vZHJvbmUtZGppLzEuMC8iXG4gICAgJwogICAgICAgICAgICArICJcbiAgICAiLmpvaW4oW2EgZm9yIGEgaW4gYXR0cnMg
aWYgbm90IGEuc3RhcnRzd2l0aCgiZGM6IildICsgZGppKSArICI+XG4iCiAgICAgICAgICAgICcgICA8ZGM6ZGVzY3JpcHRpb24+
PHJkZjpBbHQ+PHJkZjpsaSB4bWw6bGFuZz0ieC1kZWZhdWx0Ij5QYXJjZWwgYm91bmRhcnkgZHJhd24gYnkgTm92YWsgR2Vvc3Bh
dGlhbCBTb2x1dGlvbnM8L3JkZjpsaT48L3JkZjpBbHQ+PC9kYzpkZXNjcmlwdGlvbj5cbicKICAgICAgICAgICAgJyAgPC9yZGY6
RGVzY3JpcHRpb24+XG4gPC9yZGY6UkRGPlxuPC94OnhtcG1ldGE+XG48P3hwYWNrZXQgZW5kPSJ3Ij8+JykKCgpkZWYgZmluZF9z
cmdiX2ljYygpOgogICAgZm9yIHAgaW4gKG9zLnBhdGguam9pbihvcy5lbnZpcm9uLmdldCgiU3lzdGVtUm9vdCIsIHIiQzpcV2lu
ZG93cyIpLCAiU3lzdGVtMzIiLCAic3Bvb2wiLCAiZHJpdmVycyIsICJjb2xvciIsICJzUkdCIENvbG9yIFNwYWNlIFByb2ZpbGUu
aWNtIiksCiAgICAgICAgICAgICAgIi91c3Ivc2hhcmUvY29sb3IvaWNjL2NvbG9yZC9zUkdCLmljYyIsICIvdXNyL3NoYXJlL2Nv
bG9yL2ljYy9zUkdCLmljYyIpOgogICAgICAgIGlmIG9zLnBhdGguZXhpc3RzKHApOgogICAgICAgICAgICByZXR1cm4gcAogICAg
cmV0dXJuIE5vbmUKCgpkZWYgY21kX3JlbmRlcihhKToKICAgIHQwID0gdGltZS50aW1lKCkKICAgIHdvcmsgPSBhLndvcmsKICAg
IHdpdGggb3Blbihvcy5wYXRoLmpvaW4od29yaywgInNlc3Npb24uanNvbiIpKSBhcyBmOgogICAgICAgIHNlc3Npb24gPSBqc29u
LmxvYWQoZikKICAgIG9mZnMgPSB7fQogICAgb3AgPSBvcy5wYXRoLmpvaW4od29yaywgIm9mZnNldHMuanNvbiIpCiAgICBpZiBv
cy5wYXRoLmV4aXN0cyhvcCk6CiAgICAgICAgd2l0aCBvcGVuKG9wKSBhcyBmOgogICAgICAgICAgICBvZmZzID0ganNvbi5sb2Fk
KGYpCiAgICBvdXQgPSBhLm91dCBvciBvcy5wYXRoLmpvaW4oc2Vzc2lvblsicGhvdG9zX2RpciJdLCBPVVRfTkFNRSkKICAgIG1h
ZGVfZGlycyA9IFtdCiAgICBjb2xvciA9IGhleF9yZ2IxNihhLmNvbG9yKQogICAgaWNjID0gZmluZF9zcmdiX2ljYygpCiAgICBp
bXBvcnQgYmFzZTY0CiAgICBpY2Nfb3B0ID0gW10KICAgIGlmIGljYzoKICAgICAgICB3aXRoIG9wZW4oaWNjLCAicmIiKSBhcyBm
OgogICAgICAgICAgICBpY2Nfb3B0ID0gWyJTT1VSQ0VfSUNDX1BST0ZJTEU9IiArIGJhc2U2NC5iNjRlbmNvZGUoZi5yZWFkKCkp
LmRlY29kZSgiYXNjaWkiKV0KICAgIG1hZGUgPSAwCiAgICBtYWRlX3YgPSAwCiAgICBza2lwcGVkID0gW10KICAgIGZhaWxlZCA9
IFtdCiAgICBmb3IgcGggaW4gc2Vzc2lvblsicGhvdG9zIl06CiAgICAgICAgbyA9IG9mZnMuZ2V0KHBoWyJuYW1lIl0sIHt9KQog
ICAgICAgIGlmIG8uZ2V0KCJza2lwIik6CiAgICAgICAgICAgIHNraXBwZWQuYXBwZW5kKHBoWyJuYW1lIl0pCiAgICAgICAgICAg
IHNheSgiICAlcyBsZWZ0IG91dCAoeW91IGNob3NlIExlYXZlIE91dCkiICUgcGhbIm5hbWUiXSkKICAgICAgICAgICAgY29udGlu
dWUKICAgICAgICBpZiBwaC5nZXQoImtpbmQiKSA9PSAidmlkZW8iOgogICAgICAgICAgICBzdGVwKCJEcmF3aW5nIHRoZSBib3Vu
ZGFyeSBvbiBldmVyeSBmcmFtZSBvZiAlcyIgJSBwaFsibmFtZSJdKQogICAgICAgICAgICB0cnk6CiAgICAgICAgICAgICAgICBy
ZW5kZXJfdmlkZW8ocGgsIG8sIGEsIG1hZGVfZGlycykKICAgICAgICAgICAgICAgIG1hZGVfdiArPSAxCiAgICAgICAgICAgIGV4
Y2VwdCBTdG9wIGFzIGV4OgogICAgICAgICAgICAgICAgaWYgImlzbid0IGluc3RhbGxlZCIgaW4gc3RyKGV4KToKICAgICAgICAg
ICAgICAgICAgICByYWlzZQogICAgICAgICAgICAgICAgd2h5ID0gc3RyKGV4KQogICAgICAgICAgICAgICAgaWYgd2h5LnN0YXJ0
c3dpdGgoImZmbXBlZyBzdG9wcGVkIG9uICVzOiAiICUgcGhbIm5hbWUiXSk6CiAgICAgICAgICAgICAgICAgICAgd2h5ID0gImZm
bXBlZyBzdG9wcGVkIHdoaWxlIGRyYXdpbmcgb24gaXQsIHNvIG5vIG1hcmtlZCBjb3B5IHdhcyBzYXZlZCAoJXMpIiAlIF9mZl9l
cnIod2h5LnNwbGl0KCI6ICIsIDEpWzFdKQogICAgICAgICAgICAgICAgY2hlY2soIiVzIHNraXBwZWQ6ICVzIiAlIChwaFsibmFt
ZSJdLCB3aHkpKQogICAgICAgICAgICAgICAgZmFpbGVkLmFwcGVuZCh7ImZpbGUiOiBwaFsiZmlsZSJdLCAibmFtZSI6IHBoWyJu
YW1lIl0sICJ3aHkiOiB3aHl9KQogICAgICAgICAgICBjb250aW51ZQogICAgICAgIHN0ZXAoIkRyYXdpbmcgdGhlIGJvdW5kYXJ5
IG9uICVzIiAlIHBoWyJuYW1lIl0pCiAgICAgICAgb3MubWFrZWRpcnMob3V0LCBleGlzdF9vaz1UcnVlKQogICAgICAgIGlmIG91
dCBub3QgaW4gbWFkZV9kaXJzOgogICAgICAgICAgICBtYWRlX2RpcnMuYXBwZW5kKG91dCkKICAgICAgICByaW5ncyA9IHJlYWRf
cmluZ3MocGhbInJpbmdzIl0pCiAgICAgICAgTCA9IHBoWyJsZW5zIl0KICAgICAgICBXLCBIID0gcGhbIlciXSwgcGhbIkgiXQog
ICAgICAgIGxpbmVzID0gcHJvamVjdF9yaW5ncyhyaW5ncywgTCwgVywgSCwgby5nZXQoInBhbiIsIDAuMCksIG8uZ2V0KCJ0aWx0
IiwgMC4wKSwgby5nZXQoInJvbGwiLCAwLjApLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICBmbG9hdChvLmdldCgic2Nh
bGUiLCAxLjApIG9yIDEuMCkpCiAgICAgICAgcCA9IHJlYWRfcGhvdG8ocGhbImZpbGUiXSkKICAgICAgICByZ2IgPSBkZWNvZGUo
cCwgaGFsZj1GYWxzZSkKICAgICAgICBoLCB3ID0gcmdiLnNoYXBlWzoyXQogICAgICAgIGlmICh3LCBoKSAhPSAoVywgSCk6CiAg
ICAgICAgICAgICMga2VlcCBwaXhlbHM7IG1vdmUgdGhlIGxpbmUgdG8gbWF0Y2ggKHJhcmU6IG9ubHkgd2hlbiB0aGUgcmF3IGlz
IGEgbGl0dGxlIHNtYWxsZXIgdGhhbiBpdHMgY3JvcCkKICAgICAgICAgICAgc3gsIHN5ID0gdyAvIGZsb2F0KFcpLCBoIC8gZmxv
YXQoSCkKICAgICAgICAgICAgbGluZXMgPSBbWyh1ICogc3gsIHYgKiBzeSkgZm9yIHUsIHYgaW4gbG5dIGZvciBsbiBpbiBsaW5l
c10KICAgICAgICAgICAgY2hlY2soIiVzOiBkZWNvZGVkIGF0ICVkeCVkIGluc3RlYWQgb2YgJWR4JWQ7IGxpbmUgc2NhbGVkIHRv
IG1hdGNoLiIgJSAocGhbIm5hbWUiXSwgdywgaCwgVywgSCkpCiAgICAgICAgaWYgcGguZ2V0KCJzdGlsbF9vZiIpOiAgIyBhIHN0
aWxsIGZyb20gYSB2aWRlbzogdGhlIHRoaW5uZXIgdmlkZW8gbGluZQogICAgICAgICAgICB3aWR0aCA9IGEud2lkdGggaWYgYS53
aWR0aCBlbHNlIG1heChWSURFT19MSU5FX01JTiwgVklERU9fTElORSAqIG1hdGguaHlwb3QodywgaCkpCiAgICAgICAgICAgIGVk
Z2UgPSBWSURFT19FREdFCiAgICAgICAgZWxzZToKICAgICAgICAgICAgd2lkdGggPSBhLndpZHRoIGlmIGEud2lkdGggZWxzZSBt
YXgoNC4wLCAwLjAwMzIgKiBtYXRoLmh5cG90KHcsIGgpKQogICAgICAgICAgICBlZGdlID0gMS45CiAgICAgICAgc2F5KCIgIGxp
bmUgJS4xZiBweCB3aWRlIG9uIGEgJWR4JWQgJXMiICUgKHdpZHRoLCB3LCBoLCAic3RpbGwiIGlmIHBoLmdldCgic3RpbGxfb2Yi
KSBlbHNlICJwaG90byIpKQogICAgICAgIGFfb3V0ID0gbGluZV9hbHBoYShsaW5lcywgdywgaCwgd2lkdGggKiBlZGdlKQogICAg
ICAgIGFfaW4gPSBsaW5lX2FscGhhKGxpbmVzLCB3LCBoLCB3aWR0aCkKICAgICAgICBpbWcgPSByZ2IuYXN0eXBlKG5wLmZsb2F0
MzIpCiAgICAgICAgaW1nICo9ICgxLjAgLSAwLjYgKiBhX291dClbLi4uLCBOb25lXQogICAgICAgIGNvbCA9IG5wLmFycmF5KGNv
bG9yLCBucC5mbG9hdDMyKVtOb25lLCBOb25lLCA6XQogICAgICAgIGltZyA9IGltZyAqICgxLjAgLSBhX2luWy4uLiwgTm9uZV0p
ICsgY29sICogYV9pblsuLi4sIE5vbmVdCiAgICAgICAgZGVsIGFfb3V0LCBhX2luCiAgICAgICAgaW1nID0gbnAuY2xpcChpbWcg
KyAwLjUsIDAsIDY1NTM1KS5hc3R5cGUobnAudWludDE2KQogICAgICAgIHN0ZW0gPSBvcy5wYXRoLnNwbGl0ZXh0KHBoWyJuYW1l
Il0pWzBdCiAgICAgICAgZHN0ID0gb3MucGF0aC5qb2luKG91dCwgc3RlbSArICJfUGFyY2VsLnRpZiIpCiAgICAgICAgdG1wID0g
ZHN0ICsgIi5wYXJ0LnRpZiIKICAgICAgICBkcnYgPSBnZGFsLkdldERyaXZlckJ5TmFtZSgiR1RpZmYiKQogICAgICAgIGRzID0g
ZHJ2LkNyZWF0ZSh0bXAsIHcsIGgsIDMsIGdkYWwuR0RUX1VJbnQxNiwKICAgICAgICAgICAgICAgICAgICAgICAgb3B0aW9ucz1b
IkNPTVBSRVNTPURFRkxBVEUiLCAiUFJFRElDVE9SPTIiLCAiUEhPVE9NRVRSSUM9UkdCIiwgIklOVEVSTEVBVkU9UElYRUwiLAog
ICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAiUFJPRklMRT1HZW9USUZGIiwgIkJJR1RJRkY9SUZfU0FGRVIiLCAiVElM
RUQ9Tk8iXSArIGljY19vcHQpCiAgICAgICAgZHMuU2V0TWV0YWRhdGEoW2J1aWxkX3htcChwaCwgcFsieCJdKV0sICJ4bWw6WE1Q
IikKICAgICAgICBtZCA9IHsiVElGRlRBR19TT0ZUV0FSRSI6ICJOb3ZhayBQYXJjZWwgT3ZlcmxheSAlcyIgJSBfX3ZlcnNpb25f
X30KICAgICAgICBpZiBwaC5nZXQoImRhdGV0aW1lIik6CiAgICAgICAgICAgIG1kWyJUSUZGVEFHX0RBVEVUSU1FIl0gPSBwaFsi
ZGF0ZXRpbWUiXQogICAgICAgIG1kWyJUSUZGVEFHX0lNQUdFREVTQ1JJUFRJT04iXSA9ICJQYXJjZWwgYm91bmRhcnk6ICVzIiAl
IG9zLnBhdGguYmFzZW5hbWUoc2Vzc2lvblsiYm91bmRhcnkiXSkKICAgICAgICBkcy5TZXRNZXRhZGF0YShtZCkKICAgICAgICBm
b3IgaSBpbiByYW5nZSgzKToKICAgICAgICAgICAgZHMuR2V0UmFzdGVyQmFuZChpICsgMSkuV3JpdGVBcnJheShpbWdbOiwgOiwg
aV0pCiAgICAgICAgZHMuRmx1c2hDYWNoZSgpCiAgICAgICAgZHMgPSBOb25lCiAgICAgICAgZGVsIGltZywgcmdiCiAgICAgICAg
Zm9yIGp1bmsgaW4gKHRtcCArICIuYXV4LnhtbCIsKToKICAgICAgICAgICAgaWYgb3MucGF0aC5leGlzdHMoanVuayk6CiAgICAg
ICAgICAgICAgICBvcy5yZW1vdmUoanVuaykKICAgICAgICBvcy5yZXBsYWNlKHRtcCwgZHN0KQogICAgICAgIG1hZGUgKz0gMQog
ICAgICAgIHNheSgiICBzYXZlZCAlcyAoJS4wZiBNQikiICUgKG9zLnBhdGguYmFzZW5hbWUoZHN0KSwgb3MucGF0aC5nZXRzaXpl
KGRzdCkgLyAxZTYpKQogICAgZGlycyA9IFtdCiAgICBmb3IgZCBpbiBtYWRlX2RpcnM6CiAgICAgICAgaWYgZCBub3QgaW4gZGly
czoKICAgICAgICAgICAgZGlycy5hcHBlbmQoZCkKICAgIG5vdF9tYXJrZWQgPSBsaXN0KHNlc3Npb24uZ2V0KCJub3RfbWFya2Vk
Iikgb3IgW10pCiAgICBmb3IgcGggaW4gc2Vzc2lvblsicGhvdG9zIl06CiAgICAgICAgaWYgb2Zmcy5nZXQocGhbIm5hbWUiXSwg
e30pLmdldCgic2tpcCIpOgogICAgICAgICAgICBub3RfbWFya2VkLmFwcGVuZCh7ImZpbGUiOiBwaFsiZmlsZSJdLCAibmFtZSI6
IHBoWyJuYW1lIl0sICJ3aHkiOiAieW91IGNob3NlIExlYXZlIE91dCBpbiB0aGUgY2hlY2sgd2luZG93LiJ9KQogICAgbm90X21h
cmtlZCArPSBmYWlsZWQKICAgIGZvciBubSBpbiBub3RfbWFya2VkOgogICAgICAgIHNheSgiTk9UX01BUktFRDogJXM6ICVzIiAl
IChubVsibmFtZSJdLCBubVsid2h5Il0pKQogICAgaWYgbm90IGRpcnMgYW5kIG5vdF9tYXJrZWQ6CiAgICAgICAgZGlycyA9IFtv
dXRdCiAgICAgICAgb3MubWFrZWRpcnMob3V0LCBleGlzdF9vaz1UcnVlKQogICAgb3V0X24gPSBvcy5wYXRoLm5vcm1jYXNlKG9z
LnBhdGguYWJzcGF0aChvdXQpKQogICAgZGlyc19uID0gW29zLnBhdGgubm9ybWNhc2Uob3MucGF0aC5hYnNwYXRoKGQpKSBmb3Ig
ZCBpbiBkaXJzXQoKICAgIGRlZiBob21lKG5tKToKICAgICAgICBpZiBubVsiZmlsZSJdLmxvd2VyKCkuZW5kc3dpdGgoUEhPVE9f
RVhUKSBhbmQgb3V0X24gaW4gZGlyc19uOgogICAgICAgICAgICByZXR1cm4gb3V0X24KICAgICAgICBoID0gb3MucGF0aC5ub3Jt
Y2FzZShvcy5wYXRoLmFic3BhdGgob3MucGF0aC5qb2luKG9zLnBhdGguZGlybmFtZShubVsiZmlsZSJdKSwgT1VUX05BTUUpKSkK
ICAgICAgICByZXR1cm4gaCBpZiBoIGluIGRpcnNfbiBlbHNlIGRpcnNfblswXQogICAgZm9yIGQgaW4gZGlyczoKICAgICAgICBk
X24gPSBvcy5wYXRoLm5vcm1jYXNlKG9zLnBhdGguYWJzcGF0aChkKSkKICAgICAgICBoZXJlID0gW25tIGZvciBubSBpbiBub3Rf
bWFya2VkIGlmIGhvbWUobm0pID09IGRfbl0KICAgICAgICB3aXRoIG9wZW4ob3MucGF0aC5qb2luKGQsICJQYXJjZWwgT3Zlcmxh
eSBTdW1tYXJ5LnR4dCIpLCAidyIsIGVuY29kaW5nPSJ1dGYtOCIpIGFzIGY6CiAgICAgICAgICAgIGYud3JpdGUoIlBhcmNlbCBP
dmVybGF5ICVzLCAlc1xuIiAlIChfX3ZlcnNpb25fXywgdGltZS5zdHJmdGltZSgiJVktJW0tJWQgJUg6JU0iKSkpCiAgICAgICAg
ICAgIGYud3JpdGUoIkJvdW5kYXJ5OiAlcyAoJS4xZiBhY3JlcyVzKVxuXG4iICUgKHNlc3Npb25bImJvdW5kYXJ5Il0sIHNlc3Np
b25bImFjcmVzIl0sICIsIGVhY2ggcGFyY2VsIiBpZiBzZXNzaW9uWyJlYWNoX3BhcmNlbCJdIGVsc2UgIiIpKQogICAgICAgICAg
ICBmb3IgcGggaW4gc2Vzc2lvblsicGhvdG9zIl06CiAgICAgICAgICAgICAgICBpZiBhbnkoeFsiZmlsZSJdID09IHBoWyJmaWxl
Il0gZm9yIHggaW4gZmFpbGVkKToKICAgICAgICAgICAgICAgICAgICBjb250aW51ZQogICAgICAgICAgICAgICAgd2hlcmUgPSBv
cy5wYXRoLmpvaW4ob3MucGF0aC5kaXJuYW1lKHBoWyJmaWxlIl0pLCBPVVRfTkFNRSkgaWYgcGguZ2V0KCJraW5kIikgPT0gInZp
ZGVvIiBlbHNlIG91dAogICAgICAgICAgICAgICAgaWYgb3MucGF0aC5ub3JtY2FzZShvcy5wYXRoLmFic3BhdGgod2hlcmUpKSAh
PSBvcy5wYXRoLm5vcm1jYXNlKG9zLnBhdGguYWJzcGF0aChkKSk6CiAgICAgICAgICAgICAgICAgICAgY29udGludWUKICAgICAg
ICAgICAgICAgIG8gPSBvZmZzLmdldChwaFsibmFtZSJdLCB7fSkKICAgICAgICAgICAgICAgIGYud3JpdGUoIiVzXG4gICVzXG4g
ICVzXG4gIFlvdXIgbnVkZ2U6ICVzXG4iICUgKAogICAgICAgICAgICAgICAgICAgIHBoWyJmaWxlIl0sIHBoWyJtZXRob2QiXSwg
IkxlbnM6ICIgKyBwaFsibGVucyJdLmdldCgic291cmNlIiwgIiIpLCAibGVmdCBvdXQiIGlmIG8uZ2V0KCJza2lwIikgZWxzZQog
ICAgICAgICAgICAgICAgICAgICgicGFuICUuMmYsIHRpbHQgJS4yZiwgcm9sbCAlLjJmIGRlZywgc2l6ZSB4JS4zZiIgJSAoby5n
ZXQoInBhbiIsIDApLCBvLmdldCgidGlsdCIsIDApLCBvLmdldCgicm9sbCIsIDApLAogICAgICAgICAgICAgICAgICAgICAgICAg
ICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIG8uZ2V0KCJzY2FsZSIsIDEuMCkgb3IgMS4wKSkg
aWYgbyBlbHNlICJub25lIikpCiAgICAgICAgICAgIGlmIGhlcmU6CiAgICAgICAgICAgICAgICBmLndyaXRlKCJcbk5vdCBtYXJr
ZWQgKCVkKTpcbiIgJSBsZW4oaGVyZSkpCiAgICAgICAgICAgICAgICBmb3Igbm0gaW4gaGVyZToKICAgICAgICAgICAgICAgICAg
ICBmLndyaXRlKCIlc1xuICAlc1xuIiAlIChubVsiZmlsZSJdLCBubVsid2h5Il0pKQogICAgICAgICAgICBmLndyaXRlKCJcblRo
ZSBvcmlnaW5hbHMgYXJlIHVudG91Y2hlZC4gUGhvdG9zOiAxNi1iaXQgVElGRnMgKHNSR0IpIGZvciBMaWdodHJvb20uICIKICAg
ICAgICAgICAgICAgICAgICAiVmlkZW9zOiBzYW1lIHNpemUsIGZyYW1lIHJhdGUgYW5kIGtpbmQgb2YgdmlkZW8gYXMgdGhlIG9y
aWdpbmFsLlxuIikKICAgIGZvciBkIGluIGRpcnM6CiAgICAgICAgc2F5KCJPVVRQVVQ6ICIgKyBkKQogICAgcGFydHMgPSBbXQog
ICAgaWYgbWFkZToKICAgICAgICBwYXJ0cy5hcHBlbmQoIiVkIHBob3RvJXMiICUgKG1hZGUsICIiIGlmIG1hZGUgPT0gMSBlbHNl
ICJzIikpCiAgICBpZiBtYWRlX3Y6CiAgICAgICAgcGFydHMuYXBwZW5kKCIlZCB2aWRlbyVzIiAlIChtYWRlX3YsICIiIGlmIG1h
ZGVfdiA9PSAxIGVsc2UgInMiKSkKICAgIHNheSgiRG9uZTogJXMgd2l0aCB0aGUgYm91bmRhcnkgaW4gJS4wZiBzIiAlICgiIGFu
ZCAiLmpvaW4ocGFydHMpIG9yICJub3RoaW5nIiwgdGltZS50aW1lKCkgLSB0MCkpCgoKIyA9PT09PT09PT09PT09PT09PT09PT09
PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PSB2aWRlb3MKIyBESkkgdmlkZW8gY2xpcHMg
KE1QNC9NT1YpLiBUaGUgTWF0cmljZSA0RSAoYW5kIE1hdmljIDNFLCBNYXZpYyAzIFBybywgQWlyIDMpIHdyaXRlcyBhIGhpZGRl
biB0aW1lZC1tZXRhZGF0YQojIHRyYWNrICgiZGptZCIsIHByb3RvYnVmKSB3aXRoIHRoZSBkcm9uZSdzIEdQUyBwb3NpdGlvbiwg
YWx0aXR1ZGVzLCBhdHRpdHVkZSBhbmQgdGhlIGdpbWJhbCBhbmdsZXMgZm9yIGV2ZXJ5IGZyYW1lCiMgKGZpZWxkIGxheW91dCBm
cm9tIEV4aWZUb29sJ3MgREpJIHRhYmxlcywgcHJvdG9jb2wgZHZ0bV93YTM0NWUucHJvdG8gZm9yIHRoZSA0RSkuIE9sZGVyIGRy
b25lcyB3cml0ZSB0aGUgc2FtZQojIGtpbmQgb2YgZGF0YSBhcyBzdWJ0aXRsZXMgKGFuIC5TUlQgZmlsZSBvciBhbiBlbWJlZGRl
ZCBzdWJ0aXRsZSB0cmFjayksIHdoaWNoIGlzIHJlYWQgYXMgYSBmYWxsYmFjay4KIyBUaGVyZSBpcyBubyBsYXNlciByYW5nZSBp
biB2aWRlbywgc28gaGVpZ2h0cyBjb21lIGZyb20gdGhlIGxhc2VyIHJlYWRpbmdzIGluIHRoZSBqb2IncyBwaG90b3MgKHRpZWQg
dG8gdGhlCiMgZ3JvdW5kIG1vZGVsKSBvciwgZmFpbGluZyB0aGF0LCBmcm9tIHRoZSB0YWtlb2ZmIGhlaWdodC4KVklERU9fRVhU
ID0gKCIubXA0IiwgIi5tb3YiKQpPVVRfTkFNRSA9ICJXaXRoIFBhcmNlbCBCb3VuZGFyeSIKIyBWaWRlbyBsaW5lOiBhYm91dCBh
IHRoaXJkIGFzIHRoaWNrIGFzIG9uIHBob3RvcyAoMS4xLjAgdXNlZCB0aGUgcGhvdG8gd2lkdGggYW5kIHJlYWQgZmFyIHRvbyBo
ZWF2eSBvbiBhIG1vdmluZwojIHBpY3R1cmUpOiA0LjggcHggb24gNEssIDIuNCBweCBvbiAxMDgwcCwgd2l0aCBhIG5hcnJvd2Vy
IGRhcmsgZWRnZS4KVklERU9fTElORSA9IDAuMDAxMQpWSURFT19MSU5FX01JTiA9IDIuMApWSURFT19FREdFID0gMS42ClNNT09U
SF9TID0gMC4yNSAgICAgICMgc2Vjb25kczogdGVsZW1ldHJ5IGFuZ2xlcyBhcmUgcm91bmRlZCB0byAwLjEgZGVnLCBzbyB0aGV5
IGFyZSBzbW9vdGhlZCBvdmVyIHRoaXMgd2luZG93CiMgMzUgbW0tc3R5bGUgZGlhZ29uYWwgZmllbGQgb2YgdmlldyBvZiB0aGUg
d2lkZSBjYW1lcmEgKGZ1bGwgNDozIHNlbnNvciksIGJ5IG1vZGVsOyB1c2VkIHdoZW4gbm8gcGhvdG8gZ2l2ZXMgdGhlIGxlbnMK
V0lERV9GT1YgPSB7Ik00RSI6IDg0LjAsICJNQVRSSUNFIDRFIjogODQuMCwgIk00VCI6IDgyLjAsICJNQVRSSUNFIDRUIjogODIu
MCwgIk0zRSI6IDg0LjAsICJNQVZJQyAzRSI6IDg0LjB9CgoKZGVmIF9ib3hlcyhmLCBzdGFydCwgZW5kKToKICAgIHBvcyA9IHN0
YXJ0CiAgICB3aGlsZSBwb3MgKyA4IDw9IGVuZDoKICAgICAgICBmLnNlZWsocG9zKQogICAgICAgIGhkciA9IGYucmVhZCg4KQog
ICAgICAgIGlmIGxlbihoZHIpIDwgODoKICAgICAgICAgICAgcmV0dXJuCiAgICAgICAgc2l6ZSwgdHlwID0gc3RydWN0LnVucGFj
aygiPkk0cyIsIGhkcikKICAgICAgICBobCA9IDgKICAgICAgICBpZiBzaXplID09IDE6CiAgICAgICAgICAgIHNpemUgPSBzdHJ1
Y3QudW5wYWNrKCI+USIsIGYucmVhZCg4KSlbMF0KICAgICAgICAgICAgaGwgPSAxNgogICAgICAgIGVsaWYgc2l6ZSA9PSAwOgog
ICAgICAgICAgICBzaXplID0gZW5kIC0gcG9zCiAgICAgICAgaWYgc2l6ZSA8IGhsIG9yIHBvcyArIHNpemUgPiBlbmQgKyA4Ogog
ICAgICAgICAgICByZXR1cm4KICAgICAgICB5aWVsZCB0eXAuZGVjb2RlKCJsYXRpbi0xIiksIHBvcyArIGhsLCBtaW4ocG9zICsg
c2l6ZSwgZW5kKQogICAgICAgIHBvcyArPSBzaXplCgoKZGVmIG1wNF90cmFja3MocGF0aCk6CiAgICAiIiJUcmFja3Mgb2YgYW4g
TVA0L01PVjogaGFuZGxlciwgc2FtcGxlIGZvcm1hdCwgdGltZXNjYWxlLCBzYW1wbGUgc2l6ZXMvb2Zmc2V0cy90aW1lcywgZnJh
bWUgc2l6ZS4iIiIKICAgIHRyYWNrcyA9IFtdCiAgICB3aXRoIG9wZW4ocGF0aCwgInJiIikgYXMgZjoKICAgICAgICBmLnNlZWso
MCwgMikKICAgICAgICBlbmQgPSBmLnRlbGwoKQogICAgICAgIG1vb3YgPSBbKHMsIGUpIGZvciB0LCBzLCBlIGluIF9ib3hlcyhm
LCAwLCBlbmQpIGlmIHQgPT0gIm1vb3YiXQogICAgICAgIGlmIG5vdCBtb292OgogICAgICAgICAgICByYWlzZSBTdG9wKCIlcyBp
c24ndCBhIHZpZGVvIGZpbGUgdGhpcyB0b29sIGNhbiByZWFkIChubyBtb292IGJveCkuIiAlIG9zLnBhdGguYmFzZW5hbWUocGF0
aCkpCiAgICAgICAgZm9yIHQsIHMsIGUgaW4gX2JveGVzKGYsICptb292WzBdKToKICAgICAgICAgICAgaWYgdCAhPSAidHJhayI6
CiAgICAgICAgICAgICAgICBjb250aW51ZQogICAgICAgICAgICB0ciA9IHsiaGFuZGxlciI6ICIiLCAiZm9ybWF0IjogIiIsICJ0
aW1lc2NhbGUiOiAxLCAic3R0cyI6IFtdLCAic3RzYyI6IFtdLCAiY2h1bmtzIjogW10sICJzaXplcyI6IE5vbmUsCiAgICAgICAg
ICAgICAgICAgICJ3IjogMCwgImgiOiAwLCAibWVkaWFfdGltZSI6IDB9CgogICAgICAgICAgICBkZWYgd2FsayhzMSwgZTEpOgog
ICAgICAgICAgICAgICAgZm9yIHQyLCBzMiwgZTIgaW4gX2JveGVzKGYsIHMxLCBlMSk6CiAgICAgICAgICAgICAgICAgICAgaWYg
dDIgaW4gKCJtZGlhIiwgIm1pbmYiLCAic3RibCIsICJlZHRzIik6CiAgICAgICAgICAgICAgICAgICAgICAgIHdhbGsoczIsIGUy
KQogICAgICAgICAgICAgICAgICAgICAgICBjb250aW51ZQogICAgICAgICAgICAgICAgICAgIGYuc2VlayhzMikKICAgICAgICAg
ICAgICAgICAgICBkID0gZi5yZWFkKGUyIC0gczIpCiAgICAgICAgICAgICAgICAgICAgaWYgdDIgPT0gIm1kaGQiOgogICAgICAg
ICAgICAgICAgICAgICAgICB0clsidGltZXNjYWxlIl0gPSBzdHJ1Y3QudW5wYWNrKCI+SSIsIGRbMTI6MTZdIGlmIGRbMF0gPT0g
MCBlbHNlIGRbMjA6MjRdKVswXSBvciAxCiAgICAgICAgICAgICAgICAgICAgZWxpZiB0MiA9PSAiaGRsciI6CiAgICAgICAgICAg
ICAgICAgICAgICAgIHRyWyJoYW5kbGVyIl0gPSBkWzg6MTJdLmRlY29kZSgibGF0aW4tMSIpCiAgICAgICAgICAgICAgICAgICAg
ZWxpZiB0MiA9PSAiZWxzdCI6CiAgICAgICAgICAgICAgICAgICAgICAgIG4gPSBzdHJ1Y3QudW5wYWNrKCI+SSIsIGRbNDo4XSlb
MF0KICAgICAgICAgICAgICAgICAgICAgICAgaWYgbjoKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIGRbMF0gPT0gMToK
ICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBtdCA9IHN0cnVjdC51bnBhY2soIj5xIiwgZFsxNjoyNF0pWzBdCiAgICAg
ICAgICAgICAgICAgICAgICAgICAgICBlbHNlOgogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIG10ID0gc3RydWN0LnVu
cGFjaygiPmkiLCBkWzEyOjE2XSlbMF0KICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIG10IDwgMCBhbmQgbiA+IDE6ICAj
IGFuIGVtcHR5IGVkaXQgZmlyc3Q6IHVzZSB0aGUgbmV4dCBvbmUKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBtdCA9
IHN0cnVjdC51bnBhY2soIj5xIiwgZFszNjo0NF0pWzBdIGlmIGRbMF0gPT0gMSBlbHNlIHN0cnVjdC51bnBhY2soIj5pIiwgZFsy
NDoyOF0pWzBdCiAgICAgICAgICAgICAgICAgICAgICAgICAgICB0clsibWVkaWFfdGltZSJdID0gbWF4KDAsIG10KQogICAgICAg
ICAgICAgICAgICAgIGVsaWYgdDIgPT0gInN0c2QiOgogICAgICAgICAgICAgICAgICAgICAgICBpZiBsZW4oZCkgPj0gMTY6CiAg
ICAgICAgICAgICAgICAgICAgICAgICAgICB0clsiZm9ybWF0Il0gPSBkWzEyOjE2XS5kZWNvZGUoImxhdGluLTEiKQogICAgICAg
ICAgICAgICAgICAgICAgICAgICAgZW50ID0gZFs4Ol0KICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIGxlbihlbnQpID49
IDM2OgogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIHRyWyJ3Il0sIHRyWyJoIl0gPSBzdHJ1Y3QudW5wYWNrKCI+SEgi
LCBlbnRbMzI6MzZdKQogICAgICAgICAgICAgICAgICAgICAgICAgICAgdHJbInN0c2QiXSA9IGRbODo4ICsgNTEyXQogICAgICAg
ICAgICAgICAgICAgIGVsaWYgdDIgPT0gInN0dHMiOgogICAgICAgICAgICAgICAgICAgICAgICBuID0gc3RydWN0LnVucGFjaygi
PkkiLCBkWzQ6OF0pWzBdCiAgICAgICAgICAgICAgICAgICAgICAgIHRyWyJzdHRzIl0gPSBucC5mcm9tYnVmZmVyKGRbODo4ICsg
OCAqIG5dLCAiPnU0IikucmVzaGFwZShuLCAyKS5hc3R5cGUobnAuaW50NjQpCiAgICAgICAgICAgICAgICAgICAgZWxpZiB0MiA9
PSAic3RzeiI6CiAgICAgICAgICAgICAgICAgICAgICAgIHNzLCBuID0gc3RydWN0LnVucGFjaygiPklJIiwgZFs0OjEyXSkKICAg
ICAgICAgICAgICAgICAgICAgICAgdHJbInNpemVzIl0gPSAobnAuZnVsbChuLCBzcywgbnAuaW50NjQpIGlmIHNzIGVsc2UgbnAu
ZnJvbWJ1ZmZlcihkWzEyOjEyICsgNCAqIG5dLCAiPnU0IikuYXN0eXBlKG5wLmludDY0KSkKICAgICAgICAgICAgICAgICAgICBl
bGlmIHQyID09ICJzdHNjIjoKICAgICAgICAgICAgICAgICAgICAgICAgbiA9IHN0cnVjdC51bnBhY2soIj5JIiwgZFs0OjhdKVsw
XQogICAgICAgICAgICAgICAgICAgICAgICB0clsic3RzYyJdID0gbnAuZnJvbWJ1ZmZlcihkWzg6OCArIDEyICogbl0sICI+dTQi
KS5yZXNoYXBlKG4sIDMpLmFzdHlwZShucC5pbnQ2NCkKICAgICAgICAgICAgICAgICAgICBlbGlmIHQyID09ICJzdGNvIjoKICAg
ICAgICAgICAgICAgICAgICAgICAgbiA9IHN0cnVjdC51bnBhY2soIj5JIiwgZFs0OjhdKVswXQogICAgICAgICAgICAgICAgICAg
ICAgICB0clsiY2h1bmtzIl0gPSBucC5mcm9tYnVmZmVyKGRbODo4ICsgNCAqIG5dLCAiPnU0IikuYXN0eXBlKG5wLmludDY0KQog
ICAgICAgICAgICAgICAgICAgIGVsaWYgdDIgPT0gImNvNjQiOgogICAgICAgICAgICAgICAgICAgICAgICBuID0gc3RydWN0LnVu
cGFjaygiPkkiLCBkWzQ6OF0pWzBdCiAgICAgICAgICAgICAgICAgICAgICAgIHRyWyJjaHVua3MiXSA9IG5wLmZyb21idWZmZXIo
ZFs4OjggKyA4ICogbl0sICI+dTgiKS5hc3R5cGUobnAuaW50NjQpCiAgICAgICAgICAgIHdhbGsocywgZSkKICAgICAgICAgICAg
c2l6ZXMgPSB0clsic2l6ZXMiXQogICAgICAgICAgICBpZiBzaXplcyBpcyBOb25lIG9yIG5vdCBsZW4odHJbImNodW5rcyJdKSBv
ciBub3QgbGVuKHRyWyJzdHNjIl0pIG9yIG5vdCBsZW4odHJbInN0dHMiXSk6CiAgICAgICAgICAgICAgICBjb250aW51ZQogICAg
ICAgICAgICAjIHNhbXBsZSBvZmZzZXRzIGZyb20gY2h1bmtzCiAgICAgICAgICAgIG9mZnMgPSBucC56ZXJvcyhsZW4oc2l6ZXMp
LCBucC5pbnQ2NCkKICAgICAgICAgICAgc3QgPSB0clsic3RzYyJdCiAgICAgICAgICAgIG5jaCA9IGxlbih0clsiY2h1bmtzIl0p
CiAgICAgICAgICAgIGsgPSAwCiAgICAgICAgICAgIGZvciBpIGluIHJhbmdlKGxlbihzdCkpOgogICAgICAgICAgICAgICAgYzAg
PSBpbnQoc3RbaSwgMF0pIC0gMQogICAgICAgICAgICAgICAgYzEgPSBpbnQoc3RbaSArIDEsIDBdKSAtIDEgaWYgaSArIDEgPCBs
ZW4oc3QpIGVsc2UgbmNoCiAgICAgICAgICAgICAgICBzcGMgPSBpbnQoc3RbaSwgMV0pCiAgICAgICAgICAgICAgICBmb3IgYyBp
biByYW5nZShjMCwgYzEpOgogICAgICAgICAgICAgICAgICAgIGlmIGsgPj0gbGVuKHNpemVzKToKICAgICAgICAgICAgICAgICAg
ICAgICAgYnJlYWsKICAgICAgICAgICAgICAgICAgICBtID0gbWluKHNwYywgbGVuKHNpemVzKSAtIGspCiAgICAgICAgICAgICAg
ICAgICAgb2Zmc1trOmsgKyBtXSA9IHRyWyJjaHVua3MiXVtjXSArIG5wLmNvbmNhdGVuYXRlKFtbMF0sIG5wLmN1bXN1bShzaXpl
c1trOmsgKyBtIC0gMV0pXSkKICAgICAgICAgICAgICAgICAgICBrICs9IG0KICAgICAgICAgICAgdHJbIm9mZnNldHMiXSA9IG9m
ZnMKICAgICAgICAgICAgZGVsdGFzID0gbnAucmVwZWF0KHRyWyJzdHRzIl1bOiwgMV0sIHRyWyJzdHRzIl1bOiwgMF0pWzpsZW4o
c2l6ZXMpXQogICAgICAgICAgICBpZiBsZW4oZGVsdGFzKSA8IGxlbihzaXplcyk6CiAgICAgICAgICAgICAgICBkZWx0YXMgPSBu
cC5jb25jYXRlbmF0ZShbZGVsdGFzLCBucC5mdWxsKGxlbihzaXplcykgLSBsZW4oZGVsdGFzKSwgZGVsdGFzWy0xXSBpZiBsZW4o
ZGVsdGFzKSBlbHNlIDEpXSkKICAgICAgICAgICAgdHJbInRpbWVzIl0gPSAobnAuY29uY2F0ZW5hdGUoW1swXSwgbnAuY3Vtc3Vt
KGRlbHRhcylbOi0xXV0pIC0gdHJbIm1lZGlhX3RpbWUiXSkgLyBmbG9hdCh0clsidGltZXNjYWxlIl0pCiAgICAgICAgICAgIHRy
WyJkZWx0YXMiXSA9IGRlbHRhcwogICAgICAgICAgICB0cmFja3MuYXBwZW5kKHRyKQogICAgcmV0dXJuIHRyYWNrcwoKCmRlZiBf
dmFyaW50KGIsIGkpOgogICAgdiA9IDAKICAgIHNoaWZ0ID0gMAogICAgd2hpbGUgVHJ1ZToKICAgICAgICBpZiBpID49IGxlbihi
KSBvciBzaGlmdCA+IDYzOgogICAgICAgICAgICByYWlzZSBWYWx1ZUVycm9yKCJiYWQgdmFyaW50IikKICAgICAgICBjID0gYltp
XQogICAgICAgIGkgKz0gMQogICAgICAgIHYgfD0gKGMgJiAweDdGKSA8PCBzaGlmdAogICAgICAgIGlmIGMgPCAweDgwOgogICAg
ICAgICAgICByZXR1cm4gdiwgaQogICAgICAgIHNoaWZ0ICs9IDcKCgpkZWYgcGJfcGFyc2UoYnVmLCBwcmVmaXg9IiIsIG91dD1O
b25lLCBkZXB0aD0wKToKICAgICIiIkZsYXQgcHJvdG9idWYgZGVjb2RlOiB7JzMtMy00LTInOiB2YWx1ZX0uIExlbmd0aC1kZWxp
bWl0ZWQgZmllbGRzIGFyZSBrZXB0IGFzIGJ5dGVzIGFuZCBhbHNvIG9wZW5lZAogICAgYXMgbmVzdGVkIG1lc3NhZ2VzIHdoZW4g
dGhleSBwYXJzZSBjbGVhbmx5IChhcyBFeGlmVG9vbCBkb2VzKS4iIiIKICAgIGlmIG91dCBpcyBOb25lOgogICAgICAgIG91dCA9
IHt9CiAgICBpLCBuID0gMCwgbGVuKGJ1ZikKICAgIHdoaWxlIGkgPCBuOgogICAgICAgIGtleSwgaSA9IF92YXJpbnQoYnVmLCBp
KQogICAgICAgIGZuLCB3dCA9IGtleSA+PiAzLCBrZXkgJiA3CiAgICAgICAgaWYgZm4gPT0gMDoKICAgICAgICAgICAgcmFpc2Ug
VmFsdWVFcnJvcigiZmllbGQgMCIpCiAgICAgICAgcGF0aCA9ICIlcy0lZCIgJSAocHJlZml4LCBmbikgaWYgcHJlZml4IGVsc2Ug
c3RyKGZuKQogICAgICAgIGlmIHd0ID09IDA6CiAgICAgICAgICAgIHYsIGkgPSBfdmFyaW50KGJ1ZiwgaSkKICAgICAgICBlbGlm
IHd0ID09IDE6CiAgICAgICAgICAgIHYgPSBieXRlcyhidWZbaTppICsgOF0pCiAgICAgICAgICAgIGkgKz0gOAogICAgICAgIGVs
aWYgd3QgPT0gNToKICAgICAgICAgICAgdiA9IGJ5dGVzKGJ1ZltpOmkgKyA0XSkKICAgICAgICAgICAgaSArPSA0CiAgICAgICAg
ZWxpZiB3dCA9PSAyOgogICAgICAgICAgICBsbiwgaSA9IF92YXJpbnQoYnVmLCBpKQogICAgICAgICAgICB2ID0gYnl0ZXMoYnVm
W2k6aSArIGxuXSkKICAgICAgICAgICAgaSArPSBsbgogICAgICAgICAgICBpZiBpID4gbjoKICAgICAgICAgICAgICAgIHJhaXNl
IFZhbHVlRXJyb3IoInNob3J0IikKICAgICAgICAgICAgaWYgZGVwdGggPCA3IGFuZCBsbjoKICAgICAgICAgICAgICAgIHN1YiA9
IHt9CiAgICAgICAgICAgICAgICB0cnk6CiAgICAgICAgICAgICAgICAgICAgcGJfcGFyc2UodiwgcGF0aCwgc3ViLCBkZXB0aCAr
IDEpCiAgICAgICAgICAgICAgICBleGNlcHQgVmFsdWVFcnJvcjoKICAgICAgICAgICAgICAgICAgICBzdWIgPSB7fQogICAgICAg
ICAgICAgICAgZm9yIGsyLCB2MiBpbiBzdWIuaXRlbXMoKToKICAgICAgICAgICAgICAgICAgICBvdXQuc2V0ZGVmYXVsdChrMiwg
djIpCiAgICAgICAgZWxzZToKICAgICAgICAgICAgcmFpc2UgVmFsdWVFcnJvcigid2lyZSB0eXBlICVkIiAlIHd0KQogICAgICAg
IGlmIGkgPiBuOgogICAgICAgICAgICByYWlzZSBWYWx1ZUVycm9yKCJzaG9ydCIpCiAgICAgICAgb3V0LnNldGRlZmF1bHQocGF0
aCwgdikKICAgIHJldHVybiBvdXQKCgpkZWYgX3BiX2ludChkLCBrKToKICAgIHYgPSBkLmdldChrKQogICAgaWYgdiBpcyBOb25l
OgogICAgICAgIHJldHVybiAwICAjIHByb3RvYnVmIGxlYXZlcyBvdXQgZmllbGRzIHRoYXQgYXJlIDAKICAgIGlmIGlzaW5zdGFu
Y2UodiwgYnl0ZXMpOgogICAgICAgIHJldHVybiBOb25lCiAgICByZXR1cm4gdiAtICgxIDw8IDY0KSBpZiB2ID49ICgxIDw8IDYz
KSBlbHNlIHYKCgpkZWYgX3BiX2YzMihkLCBrKToKICAgIHYgPSBkLmdldChrKQogICAgaWYgdiBpcyBOb25lOgogICAgICAgIHJl
dHVybiAwLjAKICAgIHJldHVybiBzdHJ1Y3QudW5wYWNrKCI8ZiIsIHYpWzBdIGlmIGlzaW5zdGFuY2UodiwgYnl0ZXMpIGFuZCBs
ZW4odikgPT0gNCBlbHNlIE5vbmUKCgpkZWYgX3BiX2Y2NChkLCBrKToKICAgIHYgPSBkLmdldChrKQogICAgcmV0dXJuIHN0cnVj
dC51bnBhY2soIjxkIiwgdilbMF0gaWYgaXNpbnN0YW5jZSh2LCBieXRlcykgYW5kIGxlbih2KSA9PSA4IGVsc2UgTm9uZQoKCmRl
ZiBfcGJfc3RyKGQsIGspOgogICAgdiA9IGQuZ2V0KGspCiAgICBpZiBpc2luc3RhbmNlKHYsIGJ5dGVzKToKICAgICAgICB0cnk6
CiAgICAgICAgICAgIHJldHVybiB2LmRlY29kZSgidXRmLTgiKS5zdHJpcCgiXHgwMCAiKQogICAgICAgIGV4Y2VwdCBVbmljb2Rl
RGVjb2RlRXJyb3I6CiAgICAgICAgICAgIHJldHVybiAiIgogICAgcmV0dXJuICIiCgoKZGVmIHRlbGVtZXRyeV9kam1kKHBhdGgs
IHRyKToKICAgICIiIlBlci1zYW1wbGUgdGVsZW1ldHJ5IGZyb20gdGhlIERKSSBkam1kIHByb3RvYnVmIHRyYWNrLiIiIgogICAg
cmVjcyA9IFtdCiAgICBpbmZvID0geyJwcm90b2NvbCI6ICIiLCAibW9kZWwiOiAiIiwgImRhdGV0aW1lIjogIiJ9CiAgICB3aXRo
IG9wZW4ocGF0aCwgInJiIikgYXMgZjoKICAgICAgICBmb3IgaSBpbiByYW5nZShsZW4odHJbInNpemVzIl0pKToKICAgICAgICAg
ICAgZi5zZWVrKGludCh0clsib2Zmc2V0cyJdW2ldKSkKICAgICAgICAgICAgYiA9IGYucmVhZChpbnQodHJbInNpemVzIl1baV0p
KQogICAgICAgICAgICB0cnk6CiAgICAgICAgICAgICAgICBkID0gcGJfcGFyc2UoYikKICAgICAgICAgICAgZXhjZXB0IFZhbHVl
RXJyb3I6CiAgICAgICAgICAgICAgICBjb250aW51ZQogICAgICAgICAgICBpZiBub3QgaW5mb1sicHJvdG9jb2wiXToKICAgICAg
ICAgICAgICAgIGZvciBrLCB2IGluIGQuaXRlbXMoKToKICAgICAgICAgICAgICAgICAgICBpZiBpc2luc3RhbmNlKHYsIGJ5dGVz
KSBhbmQgdi5lbmRzd2l0aChiIi5wcm90byIpOgogICAgICAgICAgICAgICAgICAgICAgICBpbmZvWyJwcm90b2NvbCJdID0gdi5k
ZWNvZGUoImxhdGluLTEiKQogICAgICAgICAgICAgICAgICAgICAgICBicmVhawogICAgICAgICAgICBpZiBub3QgaW5mb1sibW9k
ZWwiXToKICAgICAgICAgICAgICAgIGluZm9bIm1vZGVsIl0gPSBfcGJfc3RyKGQsICIxLTEtMTAiKQogICAgICAgICAgICBpZiBu
b3QgaW5mb1siZGF0ZXRpbWUiXToKICAgICAgICAgICAgICAgIGluZm9bImRhdGV0aW1lIl0gPSBfcGJfc3RyKGQsICIzLTMtNC02
LTEiKQogICAgICAgICAgICBsYXQsIGxvbiA9IF9wYl9mNjQoZCwgIjMtMy00LTEtMiIpLCBfcGJfZjY0KGQsICIzLTMtNC0xLTMi
KQogICAgICAgICAgICBpZiBsYXQgaXMgTm9uZSBvciBsb24gaXMgTm9uZSBvciAobGF0ID09IDAgYW5kIGxvbiA9PSAwKToKICAg
ICAgICAgICAgICAgIGNvbnRpbnVlCiAgICAgICAgICAgIHVuaXRzID0gX3BiX2ludChkLCAiMy0zLTQtMS0xIikKICAgICAgICAg
ICAgaWYgbm90IHVuaXRzIGFuZCBhYnMobGF0KSA8IDMuMiBhbmQgYWJzKGxvbikgPCAzLjI6ICAjIHJhZGlhbnMKICAgICAgICAg
ICAgICAgIGxhdCwgbG9uID0gbWF0aC5kZWdyZWVzKGxhdCksIG1hdGguZGVncmVlcyhsb24pCiAgICAgICAgICAgIGhhc19naW1i
YWwgPSBhbnkoay5zdGFydHN3aXRoKCIzLTQtMy0iKSBmb3IgayBpbiBkKQogICAgICAgICAgICByZWNzLmFwcGVuZCh7CiAgICAg
ICAgICAgICAgICAidCI6IGZsb2F0KHRyWyJ0aW1lcyJdW2ldKSwgImxhdCI6IGxhdCwgImxvbiI6IGxvbiwKICAgICAgICAgICAg
ICAgICJhYnNfYWx0IjogKF9wYl9pbnQoZCwgIjMtMy00LTIiKSBvciAwKSAvIDEwMDAuMCwgInJlbF9hbHQiOiAoX3BiX2YzMihk
LCAiMy0zLTUtMSIpIG9yIDAuMCkgLyAxMDAwLjAsCiAgICAgICAgICAgICAgICAiZF9yb2xsIjogKF9wYl9pbnQoZCwgIjMtMy0z
LTEiKSBvciAwKSAvIDEwLjAsICJkX3BpdGNoIjogKF9wYl9pbnQoZCwgIjMtMy0zLTIiKSBvciAwKSAvIDEwLjAsCiAgICAgICAg
ICAgICAgICAiZF95YXciOiAoX3BiX2ludChkLCAiMy0zLTMtMyIpIG9yIDApIC8gMTAuMCwKICAgICAgICAgICAgICAgICJnX3Bp
dGNoIjogKF9wYl9pbnQoZCwgIjMtNC0zLTEiKSBvciAwKSAvIDEwLjAsICJnX3JvbGwiOiAoX3BiX2ludChkLCAiMy00LTMtMiIp
IG9yIDApIC8gMTAuMCwKICAgICAgICAgICAgICAgICJnX3lhdyI6IChfcGJfaW50KGQsICIzLTQtMy0zIikgb3IgMCkgLyAxMC4w
LCAiZ2ltYmFsIjogaGFzX2dpbWJhbCwKICAgICAgICAgICAgICAgICJoYXNfYWJzIjogIjMtMy00LTIiIGluIGR9KQogICAgcmV0
dXJuIHJlY3MsIGluZm8KCgpTUlRfS0VZUyA9IHsKICAgICJsYXQiOiByIig/OmxhdGl0dWRlfGxhdClccypbOj1dXHMqKFstXGQu
XSspIiwgImxvbiI6IHIiKD86bG9uZ2l0dWRlfGxvbmd0aXR1ZGV8bG9ufGxuZylccypbOj1dXHMqKFstXGQuXSspIiwKICAgICJy
ZWxfYWx0IjogciJyZWxfYWx0XHMqWzo9XVxzKihbLVxkLl0rKSIsICJhYnNfYWx0IjogciJhYnNfYWx0XHMqWzo9XVxzKihbLVxk
Ll0rKSIsCiAgICAiZ195YXciOiByIig/OmdiX3lhd3xnaW1iYWxfeWF3fGdpbWJhbHlhdylccypbOj1dXHMqKFstXGQuXSspIiwK
ICAgICJnX3BpdGNoIjogciIoPzpnYl9waXRjaHxnaW1iYWxfcGl0Y2h8Z2ltYmFscGl0Y2gpXHMqWzo9XVxzKihbLVxkLl0rKSIs
CiAgICAiZ19yb2xsIjogciIoPzpnYl9yb2xsfGdpbWJhbF9yb2xsfGdpbWJhbHJvbGwpXHMqWzo9XVxzKihbLVxkLl0rKSIsCiAg
ICAiZF95YXciOiByIig/OmRyb25lX3lhd3xmbGlnaHRfeWF3KVxzKls6PV1ccyooWy1cZC5dKykiLAp9CgoKZGVmIF9zcnRfcmVj
b3JkKHRleHQsIHQpOgogICAgciA9IHsidCI6IHR9CiAgICBmb3IgaywgcnggaW4gU1JUX0tFWVMuaXRlbXMoKToKICAgICAgICBt
ID0gcmUuc2VhcmNoKHJ4LCB0ZXh0LCByZS5JKQogICAgICAgIGlmIG06CiAgICAgICAgICAgIHRyeToKICAgICAgICAgICAgICAg
IHJba10gPSBmbG9hdChtLmdyb3VwKDEpKQogICAgICAgICAgICBleGNlcHQgVmFsdWVFcnJvcjoKICAgICAgICAgICAgICAgIHBh
c3MKICAgIG0gPSByZS5zZWFyY2gociJHXC5QUllccypcKFxzKihbLVxkLl0rKVxzKixccyooWy1cZC5dKylccyosXHMqKFstXGQu
XSspIiwgdGV4dCkKICAgIGlmIG06CiAgICAgICAgclsiZ19waXRjaCJdLCByWyJnX3JvbGwiXSwgclsiZ195YXciXSA9IChmbG9h
dCh4KSBmb3IgeCBpbiBtLmdyb3VwcygpKQogICAgaWYgImxhdCIgbm90IGluIHIgb3IgImxvbiIgbm90IGluIHI6CiAgICAgICAg
cmV0dXJuIE5vbmUKICAgIHIuc2V0ZGVmYXVsdCgiZ19yb2xsIiwgMC4wKQogICAgclsiZ2ltYmFsIl0gPSAiZ195YXciIGluIHIg
YW5kICJnX3BpdGNoIiBpbiByCiAgICByLnNldGRlZmF1bHQoInJlbF9hbHQiLCAwLjApCiAgICByWyJoYXNfYWJzIl0gPSAiYWJz
X2FsdCIgaW4gcgogICAgci5zZXRkZWZhdWx0KCJhYnNfYWx0IiwgMC4wKQogICAgci5zZXRkZWZhdWx0KCJkX3lhdyIsIHIuZ2V0
KCJnX3lhdyIsIDAuMCkpCiAgICByZXR1cm4gcgoKCmRlZiB0ZWxlbWV0cnlfc3J0X2ZpbGUocGF0aCk6CiAgICB3aXRoIG9wZW4o
cGF0aCwgZW5jb2Rpbmc9InV0Zi04IiwgZXJyb3JzPSJyZXBsYWNlIikgYXMgZjoKICAgICAgICB0eHQgPSBmLnJlYWQoKQogICAg
cmVjcyA9IFtdCiAgICBmb3IgYmxvY2sgaW4gcmUuc3BsaXQociJcblxzKlxuIiwgdHh0LnJlcGxhY2UoIlxyIiwgIiIpKToKICAg
ICAgICBtID0gcmUuc2VhcmNoKHIiKFxkKyk6KFxkKyk6KFxkKylbLC5dKFxkKylccyotLT4iLCBibG9jaykKICAgICAgICBpZiBu
b3QgbToKICAgICAgICAgICAgY29udGludWUKICAgICAgICBoLCBtaSwgcywgbXMgPSBtLmdyb3VwcygpCiAgICAgICAgdCA9IGlu
dChoKSAqIDM2MDAgKyBpbnQobWkpICogNjAgKyBpbnQocykgKyBpbnQobXMpIC8gKDEwLjAgKiogbGVuKG1zKSkKICAgICAgICBy
ID0gX3NydF9yZWNvcmQocmUuc3ViKHIiPFtePl0rPiIsICIgIiwgYmxvY2tbbS5lbmQoKTpdKSwgdCkKICAgICAgICBpZiByOgog
ICAgICAgICAgICByZWNzLmFwcGVuZChyKQogICAgcmV0dXJuIHJlY3MKCgpkZWYgdGVsZW1ldHJ5X3RleHRfdHJhY2socGF0aCwg
dHIpOgogICAgcmVjcyA9IFtdCiAgICB3aXRoIG9wZW4ocGF0aCwgInJiIikgYXMgZjoKICAgICAgICBmb3IgaSBpbiByYW5nZShs
ZW4odHJbInNpemVzIl0pKToKICAgICAgICAgICAgZi5zZWVrKGludCh0clsib2Zmc2V0cyJdW2ldKSkKICAgICAgICAgICAgYiA9
IGYucmVhZChpbnQodHJbInNpemVzIl1baV0pKQogICAgICAgICAgICBpZiBsZW4oYikgPCAyOgogICAgICAgICAgICAgICAgY29u
dGludWUKICAgICAgICAgICAgbG4gPSBzdHJ1Y3QudW5wYWNrKCI+SCIsIGJbOjJdKVswXQogICAgICAgICAgICB0ZXh0ID0gYlsy
OjIgKyBsbl0uZGVjb2RlKCJ1dGYtOCIsICJyZXBsYWNlIikKICAgICAgICAgICAgciA9IF9zcnRfcmVjb3JkKHRleHQsIGZsb2F0
KHRyWyJ0aW1lcyJdW2ldKSkKICAgICAgICAgICAgaWYgcjoKICAgICAgICAgICAgICAgIHJlY3MuYXBwZW5kKHIpCiAgICByZXR1
cm4gcmVjcwoKCmRlZiBfd3JhcChhKToKICAgIHJldHVybiAobnAuYXNhcnJheShhLCBmbG9hdCkgKyAxODAuMCkgJSAzNjAuMCAt
IDE4MC4wCgoKZGVmIF9zbW9vdGgoeCwgbik6CiAgICB4ID0gbnAuYXNhcnJheSh4LCBmbG9hdCkKICAgIGlmIG4gPD0gMSBvciBs
ZW4oeCkgPCAzOgogICAgICAgIHJldHVybiB4CiAgICBuID0gbWluKG4sIChsZW4oeCkgLSAxKSB8IDEpCiAgICBpZiBuIDw9IDE6
CiAgICAgICAgcmV0dXJuIHgKICAgIGsgPSBucC5vbmVzKG4pIC8gbgogICAgcGFkID0gbiAvLyAyCiAgICAjIHBhZCBlYWNoIGVu
ZCB3aXRoIGEgc3RyYWlnaHQgbGluZSBmaXR0ZWQgdG8gaXRzIGZpcnN0L2xhc3QgbiByZWFkaW5ncywgc28gYSBzdGVhZHkgdHVy
biBvcgogICAgIyBjbGltYiBpc24ndCBwdWxsZWQgYmFjayBhdCB0aGUgZW5kcyBhbmQgb25lIHJvdW5kZWQgcmVhZGluZyBhdCB0
aGUgdmVyeSBlbmQgaXNuJ3QgbWFnbmlmaWVkCiAgICBpZHggPSBucC5hcmFuZ2UobiwgZHR5cGU9ZmxvYXQpCiAgICBhID0gbnAu
cG9seWZpdChpZHgsIHhbOm5dLCAxKQogICAgYiA9IG5wLnBvbHlmaXQoaWR4LCB4Wy1uOl0sIDEpCiAgICBoZWFkID0gbnAucG9s
eXZhbChhLCBucC5hcmFuZ2UoLXBhZCwgMCwgZHR5cGU9ZmxvYXQpKQogICAgdGFpbCA9IG5wLnBvbHl2YWwoYiwgbnAuYXJhbmdl
KG4sIG4gKyBwYWQsIGR0eXBlPWZsb2F0KSkKICAgIHhwID0gbnAuY29uY2F0ZW5hdGUoW2hlYWQsIHgsIHRhaWxdKQogICAgcmV0
dXJuIG5wLmNvbnZvbHZlKHhwLCBrLCBtb2RlPSJ2YWxpZCIpWzpsZW4oeCldCgoKZGVmIGZpbmRfZmZtcGVnKCk6CiAgICB0cnk6
CiAgICAgICAgaW1wb3J0IGltYWdlaW9fZmZtcGVnCiAgICAgICAgcCA9IGltYWdlaW9fZmZtcGVnLmdldF9mZm1wZWdfZXhlKCkK
ICAgICAgICBpZiBwIGFuZCBvcy5wYXRoLmV4aXN0cyhwKToKICAgICAgICAgICAgcmV0dXJuIHAKICAgIGV4Y2VwdCBFeGNlcHRp
b246CiAgICAgICAgcGFzcwogICAgaW1wb3J0IHNodXRpbAogICAgcmV0dXJuIHNodXRpbC53aGljaCgiZmZtcGVnIikKCgpkZWYg
ZmZtcGVnX3N0cmVhbV9pbmZvKGZmLCBwYXRoKToKICAgICIiIkNvZGVjIGFuZCBwaXhlbCBmb3JtYXQgZnJvbSBmZm1wZWcncyBv
d24gZGVzY3JpcHRpb24gb2YgdGhlIGZpbGUuIiIiCiAgICBpbXBvcnQgc3VicHJvY2VzcwogICAgciA9IHN1YnByb2Nlc3MucnVu
KFtmZiwgIi1oaWRlX2Jhbm5lciIsICItaSIsIHBhdGhdLCBzdGRvdXQ9c3VicHJvY2Vzcy5QSVBFLCBzdGRlcnI9c3VicHJvY2Vz
cy5QSVBFKQogICAgdHh0ID0gci5zdGRlcnIuZGVjb2RlKCJ1dGYtOCIsICJyZXBsYWNlIikKICAgIG0gPSByZS5zZWFyY2gociJT
dHJlYW0gI1xTKy4qPzogVmlkZW86IChcdyspW15cbl0qPywgKCg/Onl1dnx5dXZqfG52fHAwKVx3KikiLCB0eHQpCiAgICByZXR1
cm4gKG0uZ3JvdXAoMSksIG0uZ3JvdXAoMikuc3BsaXQoIigiKVswXSkgaWYgbSBlbHNlIChOb25lLCBOb25lKQoKCmRlZiByZWFk
X3ZpZGVvKHBhdGgsIHBob3Rvcyk6CiAgICAiIiJFdmVyeXRoaW5nIGFib3V0IG9uZSBjbGlwIHRoYXQgcGxhY2luZyB0aGUgbGlu
ZSBuZWVkcywgZnJhbWUgYnkgZnJhbWUuIiIiCiAgICB2ID0geyJmaWxlIjogcGF0aCwgIm5hbWUiOiBvcy5wYXRoLmJhc2VuYW1l
KHBhdGgpLCAibm90ZXMiOiBbXSwgImNoZWNrcyI6IFtdfQogICAgdHJhY2tzID0gbXA0X3RyYWNrcyhwYXRoKQogICAgdmlkcyA9
IFt0IGZvciB0IGluIHRyYWNrcyBpZiB0WyJoYW5kbGVyIl0gPT0gInZpZGUiIGFuZCB0WyJ3Il0gYW5kIHRbImZvcm1hdCJdIG5v
dCBpbiAoImpwZWciLCAibWpwZyIpXQogICAgaWYgbm90IHZpZHM6CiAgICAgICAgcmFpc2UgU3RvcCgiJXMgaGFzIG5vIHZpZGVv
IHBpY3R1cmUgdHJhY2suIiAlIHZbIm5hbWUiXSkKICAgIHZ0ID0gbWF4KHZpZHMsIGtleT1sYW1iZGEgdDogdFsidyJdICogdFsi
aCJdKQogICAgVywgSCA9IGludCh2dFsidyJdKSwgaW50KHZ0WyJoIl0pCiAgICBuID0gbGVuKHZ0WyJzaXplcyJdKQogICAgZCA9
IG5wLm1lZGlhbih2dFsiZGVsdGFzIl0pIGlmIGxlbih2dFsiZGVsdGFzIl0pIGVsc2UgMQogICAgZnJvbSBmcmFjdGlvbnMgaW1w
b3J0IEZyYWN0aW9uCiAgICBmciA9IEZyYWN0aW9uKGludCh2dFsidGltZXNjYWxlIl0pLCBpbnQoZCkpLmxpbWl0X2Rlbm9taW5h
dG9yKDEwMDAwMCkKICAgIHYudXBkYXRlKFc9VywgSD1ILCBmcmFtZXM9aW50KG4pLCBmcHNfbnVtPWZyLm51bWVyYXRvciwgZnBz
X2Rlbj1mci5kZW5vbWluYXRvciwgZnBzPWZsb2F0KGZyKSwKICAgICAgICAgICAgIGNvZGVjX3RhZz12dFsiZm9ybWF0Il0pCiAg
ICAjIHRlbGVtZXRyeQogICAgcmVjcywgaW5mbywgc3JjID0gW10sIHsicHJvdG9jb2wiOiAiIiwgIm1vZGVsIjogIiIsICJkYXRl
dGltZSI6ICIifSwgIiIKICAgIGZvciB0IGluIHRyYWNrczoKICAgICAgICBpZiB0WyJmb3JtYXQiXSA9PSAiZGptZCI6CiAgICAg
ICAgICAgIHJlY3MsIGluZm8gPSB0ZWxlbWV0cnlfZGptZChwYXRoLCB0KQogICAgICAgICAgICBzcmMgPSAidGhlIGNsaXAncyBE
SkkgZmxpZ2h0IGRhdGEgdHJhY2siICsgKCIgKCVzKSIgJSBpbmZvWyJwcm90b2NvbCJdIGlmIGluZm9bInByb3RvY29sIl0gZWxz
ZSAiIikKICAgICAgICAgICAgaWYgcmVjczoKICAgICAgICAgICAgICAgIGJyZWFrCiAgICBpZiBub3QgcmVjcyBvciBub3QgYW55
KHJbImdpbWJhbCJdIGZvciByIGluIHJlY3MpOgogICAgICAgIHN0ZW0gPSBvcy5wYXRoLnNwbGl0ZXh0KHBhdGgpWzBdCiAgICAg
ICAgZm9yIGV4dCBpbiAoIi5TUlQiLCAiLnNydCIsICIuU3J0Iik6CiAgICAgICAgICAgIGlmIG9zLnBhdGguZXhpc3RzKHN0ZW0g
KyBleHQpOgogICAgICAgICAgICAgICAgcjIgPSB0ZWxlbWV0cnlfc3J0X2ZpbGUoc3RlbSArIGV4dCkKICAgICAgICAgICAgICAg
IGlmIHIyOgogICAgICAgICAgICAgICAgICAgIHJlY3MsIHNyYyA9IHIyLCAidGhlIGNsaXAncyBzdWJ0aXRsZSBmaWxlICglcyki
ICUgb3MucGF0aC5iYXNlbmFtZShzdGVtICsgZXh0KQogICAgICAgICAgICAgICAgICAgIGJyZWFrCiAgICBpZiBub3QgcmVjcyBv
ciBub3QgYW55KHJbImdpbWJhbCJdIGZvciByIGluIHJlY3MpOgogICAgICAgIGZvciB0IGluIHRyYWNrczoKICAgICAgICAgICAg
aWYgdFsiaGFuZGxlciJdIGluICgic2J0bCIsICJ0ZXh0IiwgInN1YnQiKSBvciB0WyJmb3JtYXQiXSBpbiAoInR4M2ciLCAidGV4
dCIpOgogICAgICAgICAgICAgICAgcjIgPSB0ZWxlbWV0cnlfdGV4dF90cmFjayhwYXRoLCB0KQogICAgICAgICAgICAgICAgaWYg
cjI6CiAgICAgICAgICAgICAgICAgICAgcmVjcywgc3JjID0gcjIsICJ0aGUgY2xpcCdzIHN1YnRpdGxlIHRyYWNrIgogICAgICAg
ICAgICAgICAgICAgIGJyZWFrCiAgICBpZiBub3QgcmVjczoKICAgICAgICByYWlzZSBTdG9wKCIlcyBoYXMgbm8gcG9zaXRpb24g
ZGF0YSAobm8gREpJIGZsaWdodCBkYXRhIHRyYWNrLCBubyBzdWJ0aXRsZSBkYXRhKTogaXQgY2FuJ3QgYmUgbWFya2VkLiIgJSB2
WyJuYW1lIl0pCiAgICBpZiBub3QgYW55KHJbImdpbWJhbCJdIGZvciByIGluIHJlY3MpOgogICAgICAgIHJhaXNlIFN0b3AoIiVz
IHJlY29yZHMgdGhlIGRyb25lJ3MgcG9zaXRpb24gYnV0IG5vdCB0aGUgY2FtZXJhIGFuZ2xlcywgc28gaXQgY2FuJ3QgYmUgbWFy
a2VkLiIgJSB2WyJuYW1lIl0pCiAgICByZWNzLnNvcnQoa2V5PWxhbWJkYSByOiByWyJ0Il0pCiAgICB2WyJtb2RlbCJdID0gaW5m
by5nZXQoIm1vZGVsIikgb3IgIiIKICAgIHZbImRhdGV0aW1lIl0gPSAoaW5mby5nZXQoImRhdGV0aW1lIikgb3IgIiIpLnJlcGxh
Y2UoIi0iLCAiOiIpCiAgICB2WyJ0ZWxlbWV0cnlfc291cmNlIl0gPSBzcmMKICAgIHZbInNhbXBsZXMiXSA9IGxlbihyZWNzKQog
ICAgVCA9IG5wLmFycmF5KFtyWyJ0Il0gZm9yIHIgaW4gcmVjc10pCiAgICBsYXQgPSBucC5hcnJheShbclsibGF0Il0gZm9yIHIg
aW4gcmVjc10pCiAgICBsb24gPSBucC5hcnJheShbclsibG9uIl0gZm9yIHIgaW4gcmVjc10pCiAgICBhYnNfYWx0ID0gbnAuYXJy
YXkoW3JbImFic19hbHQiXSBmb3IgciBpbiByZWNzXSkKICAgIHJlbF9hbHQgPSBucC5hcnJheShbclsicmVsX2FsdCJdIGZvciBy
IGluIHJlY3NdKQogICAgZ3ksIGdwLCBnciA9IChucC5hcnJheShbcltrXSBmb3IgciBpbiByZWNzXSkgZm9yIGsgaW4gKCJnX3lh
dyIsICJnX3BpdGNoIiwgImdfcm9sbCIpKQogICAgZHkgPSBucC5hcnJheShbclsiZF95YXciXSBmb3IgciBpbiByZWNzXSkKICAg
IHZbImhhc19hYnMiXSA9IGJvb2woYW55KHJbImhhc19hYnMiXSBmb3IgciBpbiByZWNzKSkgYW5kIGJvb2wobnAuYW55KGFic19h
bHQgIT0gMCkpCiAgICAjIGdpbWJhbCB5YXc6IGFic29sdXRlIChjb21wYXNzKSBvbiBESkkgZW50ZXJwcmlzZSBkcm9uZXM7IHNv
bWUgbW9kZWxzIGdpdmUgaXQgcmVsYXRpdmUgdG8gdGhlIGRyb25lCiAgICBkaWZmX2FicyA9IG5wLm1lZGlhbihucC5hYnMoX3dy
YXAoZ3kgLSBkeSkpKQogICAgcmVsX2xpa2UgPSBucC5tZWRpYW4obnAuYWJzKF93cmFwKGd5KSkpIDwgMyBhbmQgbnAubWVkaWFu
KG5wLmFicyhfd3JhcChkeSkpKSA+IDI1CiAgICBpZiByZWxfbGlrZSBhbmQgZGlmZl9hYnMgPiAyNToKICAgICAgICBneSA9IGR5
ICsgZ3kKICAgICAgICB2WyJjaGVja3MiXS5hcHBlbmQoInRoZSBjYW1lcmEgaGVhZGluZyBpbiB0aGlzIGNsaXAgbG9va3MgcmVs
YXRpdmUgdG8gdGhlIGRyb25lLCBzbyB0aGUgZHJvbmUncyBoZWFkaW5nIHdhcyBhZGRlZC4iKQogICAgZWxpZiBkaWZmX2FicyA+
IDQ1OgogICAgICAgIHZbImNoZWNrcyJdLmFwcGVuZCgidGhlIGNhbWVyYSBhbmQgZHJvbmUgaGVhZGluZ3MgZGlmZmVyIGJ5ICUu
MGYgZGVnIG9uIGF2ZXJhZ2U7IGlmIHRoZSBsaW5lIGlzIHR1cm5lZCwgbnVkZ2UgaXQuIiAlIGRpZmZfYWJzKQogICAgIyByZXNh
bXBsZSB0byBmcmFtZXMsIHNtb290aGluZyB0aGUgMC4xLWRlZ3JlZSBzdGVwcwogICAgZHQgPSBucC5tZWRpYW4obnAuZGlmZihU
KSkgaWYgbGVuKFQpID4gMSBlbHNlIDEuMCAvIHZbImZwcyJdCiAgICBrID0gbWF4KDEsIGludChyb3VuZChTTU9PVEhfUyAvIG1h
eChkdCwgMWUtMykpKSB8IDEpCiAgICB5YXdfdSA9IG5wLmRlZ3JlZXMobnAudW53cmFwKG5wLnJhZGlhbnMoZ3kpKSkKICAgIGZ0
ID0gbnAuYXJhbmdlKG4pIC8gdlsiZnBzIl0KICAgIGlmIGxlbihUKSA+IDEgYW5kIChmdFstMV0gPiBUWy0xXSArIDEuMCBvciBm
dFswXSA8IFRbMF0gLSAxLjApOgogICAgICAgIHZbImNoZWNrcyJdLmFwcGVuZCgidGhlIGZsaWdodCBkYXRhIGNvdmVycyAlLjBm
LSUuMGYgcyBvZiBhICUuMGYgcyBjbGlwOyB0aGUgZW5kcyB1c2UgdGhlIG5lYXJlc3QgcmVhZGluZy4iICUgKFRbMF0sIFRbLTFd
LCBmdFstMV0pKQogICAgaXAgPSAobGFtYmRhIGE6IG5wLmludGVycChmdCwgVCwgYSkpIGlmIGxlbihUKSA+IDEgZWxzZSAobGFt
YmRhIGE6IG5wLmZ1bGwobiwgYVswXSkpCiAgICB2WyJ0cmFjayJdID0gewogICAgICAgICJsYXQiOiBpcChfc21vb3RoKGxhdCwg
aykpLCAibG9uIjogaXAoX3Ntb290aChsb24sIGspKSwKICAgICAgICAiYWJzX2FsdCI6IGlwKF9zbW9vdGgoYWJzX2FsdCwgaykp
LCAicmVsX2FsdCI6IGlwKF9zbW9vdGgocmVsX2FsdCwgaykpLAogICAgICAgICJ5YXciOiBpcChfc21vb3RoKHlhd191LCBrKSkg
JSAzNjAuMCwgInBpdGNoIjogaXAoX3Ntb290aChncCwgaykpLCAicm9sbCI6IGlwKF9zbW9vdGgoZ3IsIGspKSwKICAgIH0KICAg
IHZbImxhdCJdLCB2WyJsb24iXSA9IGZsb2F0KG5wLm1lZGlhbihsYXQpKSwgZmxvYXQobnAubWVkaWFuKGxvbikpCiAgICB2WyJs
ZW5zIl0gPSB2aWRlb19sZW5zKHYsIHBob3RvcykKICAgIHJldHVybiB2CgoKZGVmIHZpZGVvX2xlbnModiwgcGhvdG9zKToKICAg
ICIiIlBpbmhvbGUgbGVucyBmb3IgdGhlIGNsaXA6IGEgam9iIHBob3RvJ3MgY2FsaWJyYXRlZCBmb2NhbCBsZW5ndGggc2NhbGVk
IHRvIHRoZSB2aWRlbyB3aWR0aCwgZWxzZSB0aGUKICAgIGNhbWVyYSdzIHB1Ymxpc2hlZCBmaWVsZCBvZiB2aWV3LiBWaWRlbyBm
cm9tIERKSSdzIHdpZGUgY2FtZXJhIGlzIHRha2VuIGFzIGEgZnVsbC13aWR0aCAxNjo5IGN1dCBvZiB0aGUgc2Vuc29yLiIiIgog
ICAgVywgSCA9IHZbIlciXSwgdlsiSCJdCiAgICBiZXN0ID0gTm9uZQogICAgZm9yIHAgaW4gcGhvdG9zOgogICAgICAgIGlmIHAu
Z2V0KCJvcmllbnRhdGlvbiIsIDEpIGluICg1LCA2LCA3LCA4KSBvciBub3QgcC5nZXQoIlciKToKICAgICAgICAgICAgY29udGlu
dWUKICAgICAgICBMID0gcFsibGVucyJdCiAgICAgICAgaWYgImZ4IiBub3QgaW4gTDoKICAgICAgICAgICAgY29udGludWUKICAg
ICAgICBzY29yZSA9ICgyIGlmIHBbImV4dCJdID09ICIuZG5nIiBlbHNlIDEpICsgKDIgaWYgdi5nZXQoIm1vZGVsIikgYW5kIHZb
Im1vZGVsIl0udXBwZXIoKSBpbiBzdHIocC5nZXQoIm1vZGVsIiwgIiIpKS51cHBlcigpIGVsc2UgMCkKICAgICAgICBpZiBwWyJX
Il0gPCAzMDAwOgogICAgICAgICAgICBjb250aW51ZQogICAgICAgIGlmIGJlc3QgaXMgTm9uZSBvciBzY29yZSA+IGJlc3RbMF06
CiAgICAgICAgICAgIGJlc3QgPSAoc2NvcmUsIHApCiAgICBpZiBiZXN0OgogICAgICAgIHAgPSBiZXN0WzFdCiAgICAgICAgZiA9
IHBbImxlbnMiXVsiZngiXSAqIFcgLyBmbG9hdChwWyJXIl0pCiAgICAgICAgc3JjID0gImZvY2FsIGxlbmd0aCBmcm9tICVzLCBz
Y2FsZWQgdG8gdGhlIHZpZGVvIiAlIHBbIm5hbWUiXQogICAgZWxzZToKICAgICAgICBmb3YgPSBXSURFX0ZPVi5nZXQoc3RyKHYu
Z2V0KCJtb2RlbCIsICIiKSkudXBwZXIoKS5zdHJpcCgpLCA4NC4wKQogICAgICAgIGYgPSBXICogMC42MjUgLyBtYXRoLnRhbiht
YXRoLnJhZGlhbnMoZm92IC8gMi4wKSkKICAgICAgICBzcmMgPSAidGhlIGNhbWVyYSdzIHB1Ymxpc2hlZCAlLjBmIGRlZyBmaWVs
ZCBvZiB2aWV3IiAlIGZvdgogICAgICAgIGlmIHN0cih2LmdldCgibW9kZWwiLCAiIikpLnVwcGVyKCkuc3RyaXAoKSBub3QgaW4g
V0lERV9GT1Y6CiAgICAgICAgICAgIHZbImNoZWNrcyJdLmFwcGVuZCgibm8gcGhvdG8gZnJvbSB0aGlzIGRyb25lIHRvIG1lYXN1
cmUgdGhlIGxlbnMsIHNvIGEgdHlwaWNhbCB3aWRlLWNhbWVyYSB2aWV3IGlzIHVzZWQ7ICIKICAgICAgICAgICAgICAgICAgICAg
ICAgICAgICAgICJpZiB0aGUgYm91bmRhcnkgbG9va3MgdG9vIGJpZyBvciBzbWFsbCwgdXNlIFsgYW5kIF0gaW4gdGhlIGNoZWNr
IHdpbmRvdy4iKQogICAgcmV0dXJuIHsiZngiOiBmLCAiZnkiOiBmLCAiY3giOiBXIC8gMi4wLCAiY3kiOiBIIC8gMi4wLCAiazEi
OiAwLjAsICJrMiI6IDAuMCwgImszIjogMC4wLCAicDEiOiAwLjAsICJwMiI6IDAuMCwKICAgICAgICAgICAgInNvdXJjZSI6IHNy
YyArICI7IHZpZGVvIHRha2VuIGFzIGFscmVhZHkgbGVucy1jb3JyZWN0ZWQifQoKCmRlZiBkYXR1bV90aWUocGhvdG9zLCBkZW1z
KToKICAgICIiIkdyb3VuZC1tb2RlbCBoZWlnaHQgbWludXMgdGhlIGRyb25lJ3MgYWx0aXR1ZGUgYXQgdGhlIGxhc2VyIHRhcmdl
dHMgaW4gdGhlIGpvYidzIHBob3RvcyAob25lIHBlciBwaG90bykuIiIiCiAgICBvdXQgPSBbXQogICAgZm9yIHAgaW4gcGhvdG9z
OgogICAgICAgIGlmIHAuZ2V0KCJscmZfYWJzYWx0IikgaXMgTm9uZSBvciBub3QgcC5nZXQoImxyZl9sYXQiKSBvciBub3QgcC5n
ZXQoImxyZl9sb24iKSBvciAocC5nZXQoImxyZl9kaXN0Iikgb3IgMCkgPD0gMToKICAgICAgICAgICAgY29udGludWUKICAgICAg
ICBpZiBzdHIocC5nZXQoImxyZl9zdGF0dXMiLCAiIikpLmxvd2VyKCkgaW4gKCJpbnZhbGlkIiwgImVycm9yIiwgImFibm9ybWFs
IiwgIjAiKToKICAgICAgICAgICAgY29udGludWUKICAgICAgICBmb3IgZCBpbiBkZW1zOgogICAgICAgICAgICB6ID0gZC5zYW1w
bGUocFsibHJmX2xvbiJdLCBwWyJscmZfbGF0Il0pWzBdCiAgICAgICAgICAgIGlmIG5wLmlzZmluaXRlKHopOgogICAgICAgICAg
ICAgICAgb3V0LmFwcGVuZCgoZCwgeiAtIHBbImxyZl9hYnNhbHQiXSkpCiAgICAgICAgICAgICAgICBicmVhawogICAgcmV0dXJu
IG91dAoKCmRlZiBwbGFjZV92aWRlbyh2LCByaW5nc19sbCwgZGVtcywgdGllcyk6CiAgICAiIiJDYW1lcmEgaGVpZ2h0cyBmb3Ig
ZXZlcnkgZnJhbWUsIGluIHRoZSBncm91bmQgbW9kZWwncyB0ZXJtcywgcGx1cyB0aGUgYm91bmRhcnkncyBncm91bmQgaGVpZ2h0
cy4iIiIKICAgIHRrID0gdlsidHJhY2siXQogICAgY2hlY2tzID0gdlsiY2hlY2tzIl0KICAgIGRlbSA9IE5vbmUKICAgIHpjID0g
Tm9uZQogICAgbWV0aG9kID0gIiIKICAgIGlmIHRpZXMgYW5kIHYuZ2V0KCJoYXNfYWJzIik6CiAgICAgICAgZGVtID0gdGllc1sw
XVswXQogICAgICAgIG9mZnMgPSBucC5hcnJheShbbyBmb3IgZCwgbyBpbiB0aWVzIGlmIGQgaXMgZGVtXSkKICAgICAgICBvZmYg
PSBmbG9hdChucC5tZWRpYW4ob2ZmcykpCiAgICAgICAgemMgPSB0a1siYWJzX2FsdCJdICsgb2ZmCiAgICAgICAgbWV0aG9kID0g
IkhlaWdodHM6IHRoZSBjbGlwJ3MgYWx0aXR1ZGUsIHRpZWQgdG8gJXMgYnkgdGhlIGxhc2VyIHJlYWRpbmdzIGluICVkIHBob3Rv
JXMuIiAlICgKICAgICAgICAgICAgZGVtLmxhYmVsLCBsZW4ob2ZmcyksICIiIGlmIGxlbihvZmZzKSA9PSAxIGVsc2UgInMiKQog
ICAgICAgIGlmIGxlbihvZmZzKSA+IDEgYW5kIChvZmZzLm1heCgpIC0gb2Zmcy5taW4oKSkgPiAyLjA6CiAgICAgICAgICAgIGNo
ZWNrcy5hcHBlbmQoInRoZSBwaG90b3MnIGxhc2VyIHJlYWRpbmdzIGRpc2FncmVlIGJ5ICUuMWYgbSBhYm91dCB0aGUgZHJvbmUn
cyBhbHRpdHVkZTsgaWYgdGhlIGxpbmUgIgogICAgICAgICAgICAgICAgICAgICAgICAgICJzaXRzIGluc2lkZSBvciBvdXRzaWRl
IHRoZSBwcm9wZXJ0eSBhbGwgcm91bmQsIHVzZSBbIGFuZCBdLiIgJSAob2Zmcy5tYXgoKSAtIG9mZnMubWluKCkpKQogICAgZWxz
ZToKICAgICAgICBmb3IgZCBpbiBkZW1zOgogICAgICAgICAgICB6ZyA9IGQuc2FtcGxlKHRrWyJsb24iXVswXSwgdGtbImxhdCJd
WzBdKVswXQogICAgICAgICAgICBpZiBucC5pc2Zpbml0ZSh6Zyk6CiAgICAgICAgICAgICAgICBkZW0gPSBkCiAgICAgICAgICAg
ICAgICB6YyA9IHpnICsgdGtbInJlbF9hbHQiXQogICAgICAgICAgICAgICAgbWV0aG9kID0gIkhlaWdodHM6IHRha2VvZmYgaGVp
Z2h0ICsgJXMgKG5vIGxhc2VyIHJlYWRpbmdzIGluIHRoZSBqb2IncyBwaG90b3MpLiIgJSBkLmxhYmVsCiAgICAgICAgICAgICAg
ICBpZiB0a1sicmVsX2FsdCJdWzBdID4gNToKICAgICAgICAgICAgICAgICAgICBjaGVja3MuYXBwZW5kKCJoZWlnaHRzIGFzc3Vt
ZSB5b3UgdG9vayBvZmYgbGV2ZWwgd2l0aCB0aGUgZ3JvdW5kIHVuZGVyIHRoZSBjbGlwJ3MgZmlyc3QgZnJhbWU7ICIKICAgICAg
ICAgICAgICAgICAgICAgICAgICAgICAgICAgICJpZiB0aGUgYm91bmRhcnkgbG9va3MgdG9vIGJpZyBvciBzbWFsbCwgdXNlIFsg
YW5kIF0gaW4gdGhlIGNoZWNrIHdpbmRvdy4iKQogICAgICAgICAgICAgICAgYnJlYWsKICAgICAgICBpZiBkZW0gaXMgTm9uZToK
ICAgICAgICAgICAgemMgPSB0a1sicmVsX2FsdCJdLmNvcHkoKQogICAgICAgICAgICBtZXRob2QgPSAiSGVpZ2h0czogdGFrZW9m
ZiBoZWlnaHQsIGZsYXQgZ3JvdW5kLiIKICAgICAgICAgICAgY2hlY2tzLmFwcGVuZCgibm8gZ3JvdW5kIGhlaWdodHM6IHRoZSBs
aW5lIGFzc3VtZXMgZmxhdCBncm91bmQgYXQgdGFrZW9mZiBsZXZlbC4iKQogICAgemdfcmluZ3MgPSBbXQogICAgZm9yIHIgaW4g
cmluZ3NfbGw6CiAgICAgICAgaWYgZGVtIGlzIG5vdCBOb25lOgogICAgICAgICAgICB6ID0gZGVtLnNhbXBsZShyWzosIDBdLCBy
WzosIDFdKQogICAgICAgICAgICBiYWQgPSB+bnAuaXNmaW5pdGUoeikKICAgICAgICAgICAgaWYgYmFkLmFsbCgpOgogICAgICAg
ICAgICAgICAgels6XSA9IGZsb2F0KG5wLm1lZGlhbih6YyAtIHRrWyJyZWxfYWx0Il0pKQogICAgICAgICAgICBlbGlmIGJhZC5h
bnkoKToKICAgICAgICAgICAgICAgIHpbYmFkXSA9IGZsb2F0KG5wLm5hbm1lZGlhbih6KSkKICAgICAgICBlbHNlOgogICAgICAg
ICAgICB6ID0gbnAuemVyb3MobGVuKHIpKQogICAgICAgIHpnX3JpbmdzLmFwcGVuZCh6KQogICAgaGFnID0gTm9uZQogICAgaWYg
ZGVtIGlzIG5vdCBOb25lOgogICAgICAgIHpnMCA9IGRlbS5zYW1wbGUoZmxvYXQobnAubWVkaWFuKHRrWyJsb24iXSkpLCBmbG9h
dChucC5tZWRpYW4odGtbImxhdCJdKSkpWzBdCiAgICAgICAgaWYgbnAuaXNmaW5pdGUoemcwKToKICAgICAgICAgICAgaGFnID0g
ZmxvYXQobnAubWVkaWFuKHpjKSAtIHpnMCkKICAgIGVsc2U6CiAgICAgICAgaGFnID0gZmxvYXQobnAubWVkaWFuKHpjKSkKICAg
IHJldHVybiB7InpjIjogemMsICJ6ZyI6IHpnX3JpbmdzLCAibWV0aG9kIjogbWV0aG9kLCAiaGFnIjogaGFnfQoKCmRlZiBfbmVk
X3JvdChsYXQwLCBsb24wKToKICAgIGxhLCBsbyA9IG1hdGgucmFkaWFucyhsYXQwKSwgbWF0aC5yYWRpYW5zKGxvbjApCiAgICBy
ZXR1cm4gbnAuYXJyYXkoW1stbWF0aC5zaW4obGEpICogbWF0aC5jb3MobG8pLCAtbWF0aC5zaW4obGEpICogbWF0aC5zaW4obG8p
LCBtYXRoLmNvcyhsYSldLAogICAgICAgICAgICAgICAgICAgICBbLW1hdGguc2luKGxvKSwgbWF0aC5jb3MobG8pLCAwLjBdLAog
ICAgICAgICAgICAgICAgICAgICBbLW1hdGguY29zKGxhKSAqIG1hdGguY29zKGxvKSwgLW1hdGguY29zKGxhKSAqIG1hdGguc2lu
KGxvKSwgLW1hdGguc2luKGxhKV1dKQoKCmRlZiBmcmFtZV9yaW5ncyhyaW5nX2VjZWYsIHRrLCB6YywgaSk6CiAgICAiIiJCb3Vu
ZGFyeSBpbiB0aGUgY2FtZXJhJ3MgZnJhbWUgKHggcmlnaHQsIHkgZG93biwgeiBmb3J3YXJkKSBmb3IgZnJhbWUgaS4iIiIKICAg
IGxhdDAsIGxvbjAgPSBmbG9hdCh0a1sibGF0Il1baV0pLCBmbG9hdCh0a1sibG9uIl1baV0pCiAgICBDID0gZWNlZihsYXQwLCBs
b24wLCBmbG9hdCh6Y1tpXSkpCiAgICBNID0gX25lZF9yb3QobGF0MCwgbG9uMCkKICAgIFIgPSByb3RfYm9keV90b19uZWQoZmxv
YXQodGtbInlhdyJdW2ldKSwgZmxvYXQodGtbInBpdGNoIl1baV0pLCBmbG9hdCh0a1sicm9sbCJdW2ldKSkKICAgIG91dCA9IFtd
CiAgICBmb3IgUCBpbiByaW5nX2VjZWY6CiAgICAgICAgbmVkID0gKFAgLSBDKSBAIE0uVAogICAgICAgIGIgPSBuZWQgQCBSCiAg
ICAgICAgb3V0LmFwcGVuZChucC5zdGFjayhbYls6LCAxXSwgYls6LCAyXSwgYls6LCAwXV0sIC0xKSkKICAgIHJldHVybiBvdXQK
CgpkZWYgcGluaG9sZV9saW5lcyhyaW5nc19jYW0sIEwsIFcsIEgsIFJkPU5vbmUsIHNjYWxlPTEuMCwgcGFkPTAuMTUpOgogICAg
IiIiRmFzdCBwcm9qZWN0aW9uIGZvciB2aWRlbyAobm8gbGVucyBkaXN0b3J0aW9uKTogcGl4ZWwgcG9seWxpbmVzLCBjdXQgYXQg
dGhlIGxlbnMgcGxhbmUgYW5kIG5lYXIgdGhlIGZyYW1lLiIiIgogICAgZngsIGZ5LCBjeCwgY3kgPSBMWyJmeCJdICogc2NhbGUs
IExbImZ5Il0gKiBzY2FsZSwgTFsiY3giXSwgTFsiY3kiXQogICAgcmVjdCA9ICgtKGN4ICsgcGFkICogVykgLyBmeCwgKFcgLSBj
eCArIHBhZCAqIFcpIC8gZngsIC0oY3kgKyBwYWQgKiBIKSAvIGZ5LCAoSCAtIGN5ICsgcGFkICogSCkgLyBmeSkKICAgIGxpbmVz
ID0gW10KICAgIGZvciBQIGluIHJpbmdzX2NhbToKICAgICAgICBpZiBSZCBpcyBub3QgTm9uZToKICAgICAgICAgICAgUCA9IFAg
QCBSZAogICAgICAgIEEsIEIgPSBQLCBucC5yb2xsKFAsIC0xLCBheGlzPTApCiAgICAgICAgemEsIHpiID0gQVs6LCAyXSwgQls6
LCAyXQogICAgICAgIGtlZXAgPSB+KCh6YSA8IE5FQVIpICYgKHpiIDwgTkVBUikpCiAgICAgICAgZHogPSBucC53aGVyZShucC5h
YnMoemIgLSB6YSkgPCAxZS0xMiwgMWUtMTIsIHpiIC0gemEpCiAgICAgICAgdGEgPSBucC53aGVyZSh6YSA8IE5FQVIsIChORUFS
IC0gemEpIC8gZHosIDAuMCkKICAgICAgICB0YiA9IG5wLndoZXJlKHpiIDwgTkVBUiwgKE5FQVIgLSB6YSkgLyBkeiwgMS4wKQog
ICAgICAgIEEyID0gQSArIChCIC0gQSkgKiB0YVs6LCBOb25lXQogICAgICAgIEIyID0gQSArIChCIC0gQSkgKiB0Yls6LCBOb25l
XQogICAgICAgIHdpdGggbnAuZXJyc3RhdGUoZGl2aWRlPSJpZ25vcmUiLCBpbnZhbGlkPSJpZ25vcmUiKToKICAgICAgICAgICAg
eDAsIHkwID0gQTJbOiwgMF0gLyBBMls6LCAyXSwgQTJbOiwgMV0gLyBBMls6LCAyXQogICAgICAgICAgICB4MSwgeTEgPSBCMls6
LCAwXSAvIEIyWzosIDJdLCBCMls6LCAxXSAvIEIyWzosIDJdCiAgICAgICAgZHgsIGR5ID0geDEgLSB4MCwgeTEgLSB5MAogICAg
ICAgIHQwLCB0MSA9IG5wLnplcm9zKGxlbihBKSksIG5wLm9uZXMobGVuKEEpKQogICAgICAgIG9rID0ga2VlcCAmIG5wLmlzZmlu
aXRlKHgwKSAmIG5wLmlzZmluaXRlKHgxKQogICAgICAgIHdpdGggbnAuZXJyc3RhdGUoZGl2aWRlPSJpZ25vcmUiLCBpbnZhbGlk
PSJpZ25vcmUiKToKICAgICAgICAgICAgZm9yIHAsIHEgaW4gKCgtZHgsIHgwIC0gcmVjdFswXSksIChkeCwgcmVjdFsxXSAtIHgw
KSwgKC1keSwgeTAgLSByZWN0WzJdKSwgKGR5LCByZWN0WzNdIC0geTApKToKICAgICAgICAgICAgICAgIHogPSBwID09IDAKICAg
ICAgICAgICAgICAgIG9rICY9IH4oeiAmIChxIDwgMCkpCiAgICAgICAgICAgICAgICByID0gcSAvIG5wLndoZXJlKHosIDEuMCwg
cCkKICAgICAgICAgICAgICAgIHQwID0gbnAud2hlcmUoKHAgPCAwKSAmIH56LCBucC5tYXhpbXVtKHQwLCByKSwgdDApCiAgICAg
ICAgICAgICAgICB0MSA9IG5wLndoZXJlKChwID4gMCkgJiB+eiwgbnAubWluaW11bSh0MSwgciksIHQxKQogICAgICAgIG9rICY9
IHQwIDw9IHQxCiAgICAgICAgc3gsIHN5ID0geDAgKyBkeCAqIHQwLCB5MCArIGR5ICogdDAKICAgICAgICBleCwgZXkgPSB4MCAr
IGR4ICogdDEsIHkwICsgZHkgKiB0MQogICAgICAgIGJzID0gKHRhID4gMCkgfCAodDAgPiAwKQogICAgICAgIGJlID0gKHRiIDwg
MSkgfCAodDEgPCAxKQogICAgICAgIHN1LCBzdiA9IGZ4ICogc3ggKyBjeCwgZnkgKiBzeSArIGN5CiAgICAgICAgZXUsIGV2ID0g
ZnggKiBleCArIGN4LCBmeSAqIGV5ICsgY3kKICAgICAgICBjdXIgPSBbXQogICAgICAgIGlkeCA9IG5wLm5vbnplcm8ob2spWzBd
CiAgICAgICAgcHJldiA9IC0yCiAgICAgICAgZm9yIGogaW4gaWR4OgogICAgICAgICAgICBpZiBqICE9IHByZXYgKyAxIG9yIGJz
W2pdIG9yIG5vdCBjdXI6CiAgICAgICAgICAgICAgICBpZiBsZW4oY3VyKSA+IDE6CiAgICAgICAgICAgICAgICAgICAgbGluZXMu
YXBwZW5kKGN1cikKICAgICAgICAgICAgICAgIGN1ciA9IFsoZmxvYXQoc3Vbal0pLCBmbG9hdChzdltqXSkpXQogICAgICAgICAg
ICBjdXIuYXBwZW5kKChmbG9hdChldVtqXSksIGZsb2F0KGV2W2pdKSkpCiAgICAgICAgICAgIGlmIGJlW2pdOgogICAgICAgICAg
ICAgICAgbGluZXMuYXBwZW5kKGN1cikKICAgICAgICAgICAgICAgIGN1ciA9IFtdCiAgICAgICAgICAgIHByZXYgPSBqCiAgICAg
ICAgaWYgbGVuKGN1cikgPiAxOgogICAgICAgICAgICBsaW5lcy5hcHBlbmQoY3VyKQogICAgcmV0dXJuIGxpbmVzCgoKZGVmIF9s
aW5lX2xlbl9pbihsaW5lcywgVywgSCk6CiAgICB0b3QgPSAwLjAKICAgIGZvciBsbiBpbiBsaW5lczoKICAgICAgICBhID0gbnAu
YXNhcnJheShsbikKICAgICAgICBpbnNpZGUgPSAoYVs6LCAwXSA+PSAwKSAmIChhWzosIDBdIDw9IFcpICYgKGFbOiwgMV0gPj0g
MCkgJiAoYVs6LCAxXSA8PSBIKQogICAgICAgIHNlZyA9IG5wLmh5cG90KG5wLmRpZmYoYVs6LCAwXSksIG5wLmRpZmYoYVs6LCAx
XSkpCiAgICAgICAgdG90ICs9IGZsb2F0KHNlZ1tpbnNpZGVbMTpdICYgaW5zaWRlWzotMV1dLnN1bSgpKQogICAgcmV0dXJuIHRv
dAoKCmRlZiBfcnVuKGNtZCwgKiprdyk6CiAgICBpbXBvcnQgc3VicHJvY2VzcwogICAgZmxhZ3MgPSAweDA4MDAwMDAwIGlmIG9z
Lm5hbWUgPT0gIm50IiBlbHNlIDAgICMgbm8gY29uc29sZSB3aW5kb3cKICAgIHJldHVybiBzdWJwcm9jZXNzLnJ1bihjbWQsIHN0
ZG91dD1zdWJwcm9jZXNzLlBJUEUsIHN0ZGVycj1zdWJwcm9jZXNzLlBJUEUsIGNyZWF0aW9uZmxhZ3M9ZmxhZ3MsICoqa3cpCgoK
ZGVmIF9mZl9lcnIoYik6CiAgICAiIiJUaGUgbGFzdCB1c2VmdWwgbGluZSBvZiBmZm1wZWcncyBlcnJvciBvdXRwdXQsIHNob3J0
IGVub3VnaCBmb3IgYSBzdW1tYXJ5LiIiIgogICAgdHh0ID0gYi5kZWNvZGUoInV0Zi04IiwgInJlcGxhY2UiKSBpZiBpc2luc3Rh
bmNlKGIsIGJ5dGVzKSBlbHNlIHN0cihiIG9yICIiKQogICAgbGluZXMgPSBbcmUuc3ViKHIiXlxbW15cXV0qXF1ccyoiLCAiIiwg
bG4pLnN0cmlwKCkgZm9yIGxuIGluIHR4dC5zcGxpdGxpbmVzKCldCiAgICBsaW5lcyA9IFtsbiBmb3IgbG4gaW4gbGluZXMgaWYg
bG5dCiAgICByZXR1cm4gKGxpbmVzWy0xXSBpZiBsaW5lcyBlbHNlICIiKVs6MjAwXQoKCmRlZiBwcmVwYXJlX3ZpZGVvKHYsIHJp
bmdzX2xsLCBkZW1zLCB0aWVzLCB3b3JrLCBpZHgsIGZmKToKICAgIGluZm8gPSBwbGFjZV92aWRlbyh2LCByaW5nc19sbCwgZGVt
cywgdGllcykKICAgIHRrID0gdlsidHJhY2siXQogICAgcmluZ19lY2VmID0gW2VjZWYocls6LCAxXSwgcls6LCAwXSwgeikgZm9y
IHIsIHogaW4gemlwKHJpbmdzX2xsLCBpbmZvWyJ6ZyJdKV0KICAgICMgdGhlIGZyYW1lIHRoYXQgc2hvd3MgdGhlIG1vc3Qgb2Yg
dGhlIGJvdW5kYXJ5LCBmb3IgdGhlIGNoZWNrIHdpbmRvdwogICAgbiA9IHZbImZyYW1lcyJdCiAgICBzdGVwZiA9IG1heCgxLCBp
bnQocm91bmQodlsiZnBzIl0pKSkKICAgICMga2VlcCBjbGVhciBvZiB0aGUgY2xpcCdzIGxhc3QgZmV3IGZyYW1lczogZmZtcGVn
IGNhbid0IHNlZWsgb250byB0aGUgdmVyeSBsYXN0IG9uZQogICAgbGFzdCA9IG1heCgwLCBuIC0gMSAtIG1heCgzLCBpbnQocm91
bmQodlsiZnBzIl0gLyAyKSkpKQogICAgYmVzdCwgYmVzdF9pID0gLTEuMCwgMAogICAgZm9yIGkgaW4gc29ydGVkKHNldChsaXN0
KHJhbmdlKDAsIGxhc3QgKyAxLCBzdGVwZikpICsgW2xhc3RdKSk6CiAgICAgICAgbG4gPSBwaW5ob2xlX2xpbmVzKGZyYW1lX3Jp
bmdzKHJpbmdfZWNlZiwgdGssIGluZm9bInpjIl0sIGkpLCB2WyJsZW5zIl0sIHZbIlciXSwgdlsiSCJdLCBwYWQ9MC4wKQogICAg
ICAgIHMgPSBfbGluZV9sZW5faW4obG4sIHZbIlciXSwgdlsiSCJdKQogICAgICAgIGlmIHMgPiBiZXN0OgogICAgICAgICAgICBi
ZXN0LCBiZXN0X2kgPSBzLCBpCiAgICBwcmV2ID0gb3MucGF0aC5qb2luKHdvcmssICJwcmV2aWV3X3YlMDJkLmpwZyIgJSBpZHgp
CiAgICBwdyA9IG1pbigxODAwLCB2WyJXIl0pCiAgICAjIHRoZSBiZXN0IGZyYW1lIGZpcnN0OyBpZiBmZm1wZWcgY2FuJ3QgZ2l2
ZSB0aGF0IG9uZSwgdHJ5IGEgZmV3IG90aGVycyBiZWZvcmUgZ2l2aW5nIHVwIG9uIHRoZSBjbGlwCiAgICB0cmllcyA9IFtiZXN0
X2ksIGJlc3RfaSAtIGludChyb3VuZCh2WyJmcHMiXSkpLCBiZXN0X2kgLSBpbnQocm91bmQoMyAqIHZbImZwcyJdKSksIG4gLy8g
MiwgMF0KICAgIGdvdCwgZXJyLCBzZWVuID0gTm9uZSwgIiIsIHNldCgpCiAgICBmb3IgaSBpbiB0cmllczoKICAgICAgICBpID0g
bWluKG1heCgwLCBpKSwgbGFzdCkKICAgICAgICBpZiBpIGluIHNlZW46CiAgICAgICAgICAgIGNvbnRpbnVlCiAgICAgICAgc2Vl
bi5hZGQoaSkKICAgICAgICBpZiBvcy5wYXRoLmV4aXN0cyhwcmV2KToKICAgICAgICAgICAgb3MucmVtb3ZlKHByZXYpCiAgICAg
ICAgciA9IF9ydW4oW2ZmLCAiLWhpZGVfYmFubmVyIiwgIi1sb2dsZXZlbCIsICJlcnJvciIsICIteSIsICItc3MiLCAiJS4zZiIg
JSAoaSAvIHZbImZwcyJdKSwgIi1pIiwgdlsiZmlsZSJdLAogICAgICAgICAgICAgICAgICAiLWZyYW1lczp2IiwgIjEiLCAiLXZm
IiwgInNjYWxlPSVkOi0yLGZvcm1hdD15dXZqNDIwcCIgJSBwdywgIi1xOnYiLCAiMyIsIHByZXZdKQogICAgICAgIGlmIHIucmV0
dXJuY29kZSA9PSAwIGFuZCBvcy5wYXRoLmV4aXN0cyhwcmV2KSBhbmQgb3MucGF0aC5nZXRzaXplKHByZXYpID4gMDoKICAgICAg
ICAgICAgZ290ID0gaQogICAgICAgICAgICBicmVhawogICAgICAgIGVsc2U6CiAgICAgICAgICAgIGVyciA9IF9mZl9lcnIoci5z
dGRlcnIpCiAgICBpZiBnb3QgaXMgTm9uZToKICAgICAgICByYWlzZSBTdG9wKCJmZm1wZWcgY291bGRuJ3QgcmVhZCBhIHBpY3R1
cmUgZnJvbSBpdCwgc28gaXQgY2FuJ3QgYmUgbWFya2VkICglcykiICUgKGVyciBvciAibm8gcGljdHVyZSBjYW1lIG91dCIpKQog
ICAgaWYgZ290ICE9IGJlc3RfaToKICAgICAgICB2WyJjaGVja3MiXS5hcHBlbmQoInRoZSBjaGVjayB3aW5kb3cgc2hvd3MgdGhl
IGZyYW1lIGF0ICUuMWYgcyBiZWNhdXNlIGZmbXBlZyBjb3VsZG4ndCByZWFkIHRoZSBvbmUgYXQgJS4xZiBzLiIgJSAoCiAgICAg
ICAgICAgIGdvdCAvIHZbImZwcyJdLCBiZXN0X2kgLyB2WyJmcHMiXSkpCiAgICAgICAgYmVzdF9pID0gZ290CiAgICAgICAgYmVz
dCA9IF9saW5lX2xlbl9pbihwaW5ob2xlX2xpbmVzKGZyYW1lX3JpbmdzKHJpbmdfZWNlZiwgdGssIGluZm9bInpjIl0sIGJlc3Rf
aSksIHZbImxlbnMiXSwgdlsiVyJdLCB2WyJIIl0sCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIHBh
ZD0wLjApLCB2WyJXIl0sIHZbIkgiXSkKICAgIHRzZWMgPSBiZXN0X2kgLyB2WyJmcHMiXQogICAgcmluZ3NfY2FtID0gZnJhbWVf
cmluZ3MocmluZ19lY2VmLCB0aywgaW5mb1siemMiXSwgYmVzdF9pKQogICAgcmluZ19maWxlID0gb3MucGF0aC5qb2luKHdvcmss
ICJyaW5nc192JTAyZC5iaW4iICUgaWR4KQogICAgd3JpdGVfcmluZ3MocmluZ19maWxlLCByaW5nc19jYW0pCiAgICB0cmsgPSBv
cy5wYXRoLmpvaW4od29yaywgInRyYWNrX3YlMDJkLm5weiIgJSBpZHgpCiAgICBmbGF0ID0geyJ6YyI6IGluZm9bInpjIl0sICJu
cmluZ3MiOiBucC5hcnJheShbbGVuKHJpbmdzX2xsKV0pfQogICAgZm9yIGssIGEgaW4gdGsuaXRlbXMoKToKICAgICAgICBmbGF0
WyJ0a18iICsga10gPSBhCiAgICBmb3IgaiwgKHIsIHopIGluIGVudW1lcmF0ZSh6aXAocmluZ3NfbGwsIGluZm9bInpnIl0pKToK
ICAgICAgICBmbGF0WyJyaW5nJWQiICUgal0gPSBucC5jb2x1bW5fc3RhY2soW3JbOiwgMF0sIHJbOiwgMV0sIHpdKQogICAgbnAu
c2F2ZXoodHJrLCAqKmZsYXQpCiAgICBpZiBiZXN0IDw9IDA6CiAgICAgICAgdlsiY2hlY2tzIl0uYXBwZW5kKCJ0aGUgYm91bmRh
cnkgaXNuJ3QgaW4gdmlldyBpbiBhbnkgZnJhbWUgb2YgdGhpcyBjbGlwLiIpCiAgICByZXR1cm4geyJwcmV2aWV3IjogcHJldiwg
InByZXZpZXdfc2NhbGUiOiBwdyAvIGZsb2F0KHZbIlciXSksICJyaW5ncyI6IHJpbmdfZmlsZSwgInRyYWNrIjogdHJrLAogICAg
ICAgICAgICAiZnJhbWUiOiBiZXN0X2ksICJ0aW1lIjogdHNlYywgIm1ldGhvZCI6IGluZm9bIm1ldGhvZCJdLCAiaGFnIjogaW5m
b1siaGFnIl0sICJpbl92aWV3IjogYmVzdCA+IDB9CgoKZGVmIGxvYWRfdHJhY2socGF0aCk6CiAgICB6ID0gbnAubG9hZChwYXRo
KQogICAgdGsgPSB7a1szOl06IHpba10gZm9yIGsgaW4gei5maWxlcyBpZiBrLnN0YXJ0c3dpdGgoInRrXyIpfQogICAgcmluZ3Mg
PSBbelsicmluZyVkIiAlIGpdIGZvciBqIGluIHJhbmdlKGludCh6WyJucmluZ3MiXVswXSkpXQogICAgcmV0dXJuIHRrLCB6WyJ6
YyJdLCByaW5ncwoKCmRlZiBvdmVybGF5X3JnYmEobGluZXMsIG93LCBvaCwgd2lkdGgsIGNvbG9yOCk6CiAgICAiIiJSR0JBIG92
ZXJsYXkgKHN0cmFpZ2h0IGFscGhhKTogdGhlIGxpbmUgb3ZlciBhIHNvZnQgZGFyayBlZGdlLCBkcmF3biAyeCBhbmQgYXZlcmFn
ZWQgZm9yIHNtb290aCBlZGdlcy4iIiIKICAgIGFfb3V0ID0gbGluZV9hbHBoYShsaW5lcywgb3csIG9oLCB3aWR0aCAqIFZJREVP
X0VER0UpCiAgICBhX2luID0gbGluZV9hbHBoYShsaW5lcywgb3csIG9oLCB3aWR0aCkKICAgIGFsID0gYV9pbiArIDAuNiAqIGFf
b3V0ICogKDEuMCAtIGFfaW4pCiAgICBvdXQgPSBucC56ZXJvcygob2gsIG93LCA0KSwgbnAudWludDgpCiAgICB3aXRoIG5wLmVy
cnN0YXRlKGRpdmlkZT0iaWdub3JlIiwgaW52YWxpZD0iaWdub3JlIik6CiAgICAgICAgZiA9IG5wLndoZXJlKGFsID4gMCwgYV9p
biAvIGFsLCAwLjApCiAgICBmb3IgYyBpbiByYW5nZSgzKToKICAgICAgICBvdXRbLi4uLCBjXSA9IG5wLmNsaXAoY29sb3I4W2Nd
ICogZiArIDAuNSwgMCwgMjU1KS5hc3R5cGUobnAudWludDgpCiAgICBvdXRbLi4uLCAzXSA9IG5wLmNsaXAoYWwgKiAyNTUgKyAw
LjUsIDAsIDI1NSkuYXN0eXBlKG5wLnVpbnQ4KQogICAgcmV0dXJuIG91dAoKCmRlZiBwaWNrX2VuY29kZXIoZmYsIGNvZGVjLCB0
ZW5iaXQpOgogICAgIiIiU2FtZSBraW5kIG9mIHZpZGVvIGFzIHRoZSBvcmlnaW5hbDogSEVWQyBzdGF5cyBIRVZDLCBILjI2NCBz
dGF5cyBILjI2NC4gVGhlIGdyYXBoaWNzIGNhcmQncyBlbmNvZGVyCiAgICAoTlZJRElBKSBpcyB1c2VkIHdoZW4gaXQgd29ya3Ms
IGVsc2UgdGhlIENQVSBvbmUuIiIiCiAgICBpZiBjb2RlYyBpbiAoImhldmMiLCAiaDI2NSIpOgogICAgICAgIGNhbmRzID0gWygi
aGV2Y19udmVuYyIsIFsiLXByZXNldCIsICJwNSIsICItdHVuZSIsICJocSIsICItcmMiLCAidmJyIiwgIi1jcSIsICIxOCIsICIt
Yjp2IiwgIjAiXSwgInAwMTBsZSIgaWYgdGVuYml0IGVsc2UgInl1djQyMHAiKSwKICAgICAgICAgICAgICAgICAoImxpYngyNjUi
LCBbIi1jcmYiLCAiMTciLCAiLXByZXNldCIsICJtZWRpdW0iLCAiLXgyNjUtcGFyYW1zIiwgImxvZy1sZXZlbD1lcnJvciJdLCAi
eXV2NDIwcDEwbGUiIGlmIHRlbmJpdCBlbHNlICJ5dXY0MjBwIildCiAgICAgICAgdGFnID0gWyItdGFnOnYiLCAiaHZjMSJdCiAg
ICBlbHNlOgogICAgICAgIGNhbmRzID0gWygiaDI2NF9udmVuYyIsIFsiLXByZXNldCIsICJwNSIsICItdHVuZSIsICJocSIsICIt
cmMiLCAidmJyIiwgIi1jcSIsICIxNyIsICItYjp2IiwgIjAiXSwgInl1djQyMHAiKSwKICAgICAgICAgICAgICAgICAoImxpYngy
NjQiLCBbIi1jcmYiLCAiMTYiLCAiLXByZXNldCIsICJtZWRpdW0iXSwgInl1djQyMHAxMGxlIiBpZiB0ZW5iaXQgZWxzZSAieXV2
NDIwcCIpXQogICAgICAgIGlmIHRlbmJpdDoKICAgICAgICAgICAgY2FuZHMgPSBjYW5kc1sxOl0KICAgICAgICB0YWcgPSBbXQog
ICAgZm9yIG5hbWUsIG9wdHMsIHBpeCBpbiBjYW5kczoKICAgICAgICByID0gX3J1bihbZmYsICItaGlkZV9iYW5uZXIiLCAiLWxv
Z2xldmVsIiwgImVycm9yIiwgIi1mIiwgImxhdmZpIiwgIi1pIiwgInRlc3RzcmM9c2l6ZT02NDB4MzYwOnJhdGU9MzAiLCAiLWZy
YW1lczp2IiwgIjMiLAogICAgICAgICAgICAgICAgICAiLXBpeF9mbXQiLCBwaXgsICItYzp2IiwgbmFtZV0gKyBvcHRzICsgWyIt
ZiIsICJudWxsIiwgIi0iXSkKICAgICAgICBpZiByLnJldHVybmNvZGUgPT0gMDoKICAgICAgICAgICAgcmV0dXJuIG5hbWUsIG9w
dHMgKyB0YWcsIHBpeAogICAgcmFpc2UgU3RvcCgiZmZtcGVnIGhhcyBubyBlbmNvZGVyIGZvciAlcyBoZXJlLiIgJSBjb2RlYykK
CgpkZWYgcmVuZGVyX3ZpZGVvKHBoLCBvLCBhLCBtYWRlX2RpcnMpOgogICAgaW1wb3J0IHN1YnByb2Nlc3MKICAgIGZmID0gZmlu
ZF9mZm1wZWcoKQogICAgaWYgbm90IGZmOgogICAgICAgIHNheSgiTkVFRF9GRk1QRUciKQogICAgICAgIHJhaXNlIFN0b3AoIk1h
cmtpbmcgdmlkZW9zIG5lZWRzIGZmbXBlZywgd2hpY2ggaXNuJ3QgaW5zdGFsbGVkIHlldC4iKQogICAgdGssIHpjLCByaW5ncyA9
IGxvYWRfdHJhY2socGhbInZpZGVvIl1bInRyYWNrIl0pCiAgICByaW5nX2VjZWYgPSBbZWNlZihyWzosIDFdLCByWzosIDBdLCBy
WzosIDJdKSBmb3IgciBpbiByaW5nc10KICAgIFcsIEgsIG4gPSBwaFsiVyJdLCBwaFsiSCJdLCBwaFsidmlkZW8iXVsiZnJhbWVz
Il0KICAgIEwgPSBwaFsibGVucyJdCiAgICBSZCA9IGRlbHRhX21hdHJpeChvLmdldCgicGFuIiwgMC4wKSwgby5nZXQoInRpbHQi
LCAwLjApLCBvLmdldCgicm9sbCIsIDAuMCkpCiAgICBzY2FsZSA9IGZsb2F0KG8uZ2V0KCJzY2FsZSIsIDEuMCkgb3IgMS4wKQog
ICAgZGl2ID0gMiBpZiBXID49IDI1MDAgZWxzZSAxCiAgICBvdywgb2ggPSBXIC8vIGRpdiwgSCAvLyBkaXYKICAgIHdpZHRoID0g
KGEud2lkdGggaWYgYS53aWR0aCBlbHNlIG1heChWSURFT19MSU5FX01JTiwgVklERU9fTElORSAqIG1hdGguaHlwb3QoVywgSCkp
KSAvIGRpdgogICAgYzE2ID0gaGV4X3JnYjE2KGEuY29sb3IpCiAgICBjb2xvcjggPSBbYyAvLyAyNTcgZm9yIGMgaW4gYzE2XQog
ICAgY29kZWMsIHBpeF9zcmMgPSBmZm1wZWdfc3RyZWFtX2luZm8oZmYsIHBoWyJmaWxlIl0pCiAgICB0ZW5iaXQgPSBib29sKHBp
eF9zcmMgYW5kICIxMCIgaW4gcGl4X3NyYykKICAgIGVuYywgZW9wdHMsIHBpeCA9IHBpY2tfZW5jb2RlcihmZiwgY29kZWMgb3Ig
ImgyNjQiLCB0ZW5iaXQpCiAgICBvdXRfZGlyID0gb3MucGF0aC5qb2luKG9zLnBhdGguZGlybmFtZShwaFsiZmlsZSJdKSwgT1VU
X05BTUUpCiAgICBvcy5tYWtlZGlycyhvdXRfZGlyLCBleGlzdF9vaz1UcnVlKQogICAgbWFkZV9kaXJzLmFwcGVuZChvdXRfZGly
KQogICAgc3RlbSwgZXh0ID0gb3MucGF0aC5zcGxpdGV4dChwaFsibmFtZSJdKQogICAgZHN0ID0gb3MucGF0aC5qb2luKG91dF9k
aXIsIHN0ZW0gKyAiX1BhcmNlbCIgKyAoZXh0IGlmIGV4dC5sb3dlcigpIGluIFZJREVPX0VYVCBlbHNlICIubXA0IikpCiAgICB0
bXAgPSBvcy5wYXRoLmpvaW4ob3V0X2Rpciwgc3RlbSArICJfUGFyY2VsLnBhcnQiICsgKGV4dCBpZiBleHQubG93ZXIoKSBpbiBW
SURFT19FWFQgZWxzZSAiLm1wNCIpKQogICAgbG9nID0gb3MucGF0aC5qb2luKGEud29yaywgImZmbXBlZ18lcy5sb2ciICUgc3Rl
bSkKICAgIHNheSgiICAlZHglZCAlcyB2aWRlbyAoJXMpLCAlZCBmcmFtZXMgYXQgJS4zZyBmcHM7IGVuY29kZXIgJXMiICUgKFcs
IEgsIGNvZGVjIG9yICI/IiwgcGl4X3NyYyBvciAiPyIsIG4sIHBoWyJ2aWRlbyJdWyJmcHMiXSwgZW5jKSkKICAgIGZyID0gIiVk
LyVkIiAlIChwaFsidmlkZW8iXVsiZnBzX251bSJdLCBwaFsidmlkZW8iXVsiZnBzX2RlbiJdKQogICAgZmlsdCA9ICgiWzA6dl1z
ZXRwdHM9UFRTLVNUQVJUUFRTW2JdO1sxOnZdc2V0cHRzPVBUUy1TVEFSVFBUUyxzY2FsZT0lZDolZDpmbGFncz1iaWN1YmljLGZv
cm1hdD1yZ2JhW29dOyIKICAgICAgICAgICAgIltiXVtvXW92ZXJsYXk9MDowOmZvcm1hdD1hdXRvOmVvZl9hY3Rpb249cGFzczpz
aG9ydGVzdD0wLGZvcm1hdD0lc1t2XSIgJSAoVywgSCwgcGl4KSkKICAgIGNtZCA9IFtmZiwgIi1oaWRlX2Jhbm5lciIsICItbG9n
bGV2ZWwiLCAiZXJyb3IiLCAiLXkiLCAiLWkiLCBwaFsiZmlsZSJdLAogICAgICAgICAgICItZiIsICJyYXd2aWRlbyIsICItcGl4
X2ZtdCIsICJyZ2JhIiwgIi1zIiwgIiVkeCVkIiAlIChvdywgb2gpLCAiLWZyYW1lcmF0ZSIsIGZyLCAiLWkiLCAicGlwZTowIiwK
ICAgICAgICAgICAiLWZpbHRlcl9jb21wbGV4IiwgZmlsdCwgIi1tYXAiLCAiW3ZdIiwgIi1tYXAiLCAiMDphPyIsICItYzphIiwg
ImNvcHkiLCAiLWM6diIsIGVuY10gKyBlb3B0cyArIFsKICAgICAgICAgICAiLXBpeF9mbXQiLCBwaXgsICItbWFwX21ldGFkYXRh
IiwgIjAiLCAiLW1vdmZsYWdzIiwgIitmYXN0c3RhcnQiLCAiLWZyYW1lczp2Iiwgc3RyKG4pLCB0bXBdCiAgICBmbGFncyA9IDB4
MDgwMDAwMDAgaWYgb3MubmFtZSA9PSAibnQiIGVsc2UgMAogICAgd2l0aCBvcGVuKGxvZywgIndiIikgYXMgbGY6CiAgICAgICAg
cHJvYyA9IHN1YnByb2Nlc3MuUG9wZW4oY21kLCBzdGRpbj1zdWJwcm9jZXNzLlBJUEUsIHN0ZG91dD1zdWJwcm9jZXNzLkRFVk5V
TEwsIHN0ZGVycj1sZiwgY3JlYXRpb25mbGFncz1mbGFncykKICAgICAgICB0MCA9IHRpbWUudGltZSgpCiAgICAgICAgbGFzdCA9
IC0xCiAgICAgICAgYmxhbmsgPSBOb25lCiAgICAgICAgdHJ5OgogICAgICAgICAgICBmb3IgaSBpbiByYW5nZShuKToKICAgICAg
ICAgICAgICAgIGNhbSA9IGZyYW1lX3JpbmdzKHJpbmdfZWNlZiwgdGssIHpjLCBpKQogICAgICAgICAgICAgICAgbGluZXMgPSBw
aW5ob2xlX2xpbmVzKGNhbSwgTCwgVywgSCwgUmQsIHNjYWxlKQogICAgICAgICAgICAgICAgaWYgbGluZXM6CiAgICAgICAgICAg
ICAgICAgICAgbGluZXMgPSBbWyh1IC8gZGl2LCB2IC8gZGl2KSBmb3IgdSwgdiBpbiBsbl0gZm9yIGxuIGluIGxpbmVzXQogICAg
ICAgICAgICAgICAgICAgIGZyYW1lID0gb3ZlcmxheV9yZ2JhKGxpbmVzLCBvdywgb2gsIHdpZHRoLCBjb2xvcjgpCiAgICAgICAg
ICAgICAgICBlbHNlOgogICAgICAgICAgICAgICAgICAgIGlmIGJsYW5rIGlzIE5vbmU6CiAgICAgICAgICAgICAgICAgICAgICAg
IGJsYW5rID0gbnAuemVyb3MoKG9oLCBvdywgNCksIG5wLnVpbnQ4KQogICAgICAgICAgICAgICAgICAgIGZyYW1lID0gYmxhbmsK
ICAgICAgICAgICAgICAgIHByb2Muc3RkaW4ud3JpdGUoZnJhbWUudG9ieXRlcygpKQogICAgICAgICAgICAgICAgcGN0ID0gaW50
KDEwMCAqIChpICsgMSkgLyBuKQogICAgICAgICAgICAgICAgaWYgcGN0IC8vIDEwICE9IGxhc3QgYW5kIChwY3QgJSAxMCA9PSAw
KToKICAgICAgICAgICAgICAgICAgICBsYXN0ID0gcGN0IC8vIDEwCiAgICAgICAgICAgICAgICAgICAgZWwgPSB0aW1lLnRpbWUo
KSAtIHQwCiAgICAgICAgICAgICAgICAgICAgc2F5KCIgICVzOiAlZCUlICglZCBvZiAlZCBmcmFtZXMsICUuMGYgcyBzbyBmYXIp
IiAlIChwaFsibmFtZSJdLCBwY3QsIGkgKyAxLCBuLCBlbCkpCiAgICAgICAgICAgIHByb2Muc3RkaW4uY2xvc2UoKQogICAgICAg
IGV4Y2VwdCAoQnJva2VuUGlwZUVycm9yLCBPU0Vycm9yKToKICAgICAgICAgICAgcGFzcwogICAgICAgIHJjID0gcHJvYy53YWl0
KCkKICAgIGlmIHJjICE9IDAgb3Igbm90IG9zLnBhdGguZXhpc3RzKHRtcCk6CiAgICAgICAgdHJ5OgogICAgICAgICAgICB3aXRo
IG9wZW4obG9nLCBlbmNvZGluZz0idXRmLTgiLCBlcnJvcnM9InJlcGxhY2UiKSBhcyBsZjoKICAgICAgICAgICAgICAgIHRhaWwg
PSBsZi5yZWFkKClbLTQwMDpdCiAgICAgICAgZXhjZXB0IEV4Y2VwdGlvbjoKICAgICAgICAgICAgdGFpbCA9ICIiCiAgICAgICAg
aWYgb3MucGF0aC5leGlzdHModG1wKToKICAgICAgICAgICAgb3MucmVtb3ZlKHRtcCkKICAgICAgICByYWlzZSBTdG9wKCJmZm1w
ZWcgc3RvcHBlZCBvbiAlczogJXMiICUgKHBoWyJuYW1lIl0sIHRhaWwuc3RyaXAoKSBvciAiZXhpdCBjb2RlICVkIiAlIHJjKSkK
ICAgIG9zLnJlcGxhY2UodG1wLCBkc3QpCiAgICBzYXkoIiAgc2F2ZWQgJXMgKCUuMGYgTUIpIiAlIChvcy5wYXRoLmJhc2VuYW1l
KGRzdCksIG9zLnBhdGguZ2V0c2l6ZShkc3QpIC8gMWU2KSkKICAgIHJldHVybiBkc3QKCgojID09PT09PT09PT09PT09PT09PT09
PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09IG1haW4KZGVmIHBhcnNlKGFyZ3YpOgog
ICAgaW1wb3J0IGFyZ3BhcnNlCiAgICBpZiBsZW4oYXJndikgPT0gMSBhbmQgYXJndlswXS5zdGFydHN3aXRoKCJAIik6CiAgICAg
ICAgd2l0aCBvcGVuKGFyZ3ZbMF1bMTpdLCBlbmNvZGluZz0idXRmLTgtc2lnIikgYXMgZjoKICAgICAgICAgICAgYXJndiA9IFts
bi5yc3RyaXAoIlxyXG4iKSBmb3IgbG4gaW4gZiBpZiBsbi5zdHJpcCgpXQogICAgYXAgPSBhcmdwYXJzZS5Bcmd1bWVudFBhcnNl
cigpCiAgICBzdWIgPSBhcC5hZGRfc3VicGFyc2VycyhkZXN0PSJjbWQiKQogICAgcDEgPSBzdWIuYWRkX3BhcnNlcigicHJlcGFy
ZSIpCiAgICBwMS5hZGRfYXJndW1lbnQoIi0tcGhvdG9zIiwgcmVxdWlyZWQ9VHJ1ZSkKICAgIHAxLmFkZF9hcmd1bWVudCgiLS1i
b3VuZGFyeSIsIHJlcXVpcmVkPVRydWUpCiAgICBwMS5hZGRfYXJndW1lbnQoIi0td29yayIsIHJlcXVpcmVkPVRydWUpCiAgICBw
MS5hZGRfYXJndW1lbnQoIi0tam9iIikKICAgIHAxLmFkZF9hcmd1bWVudCgiLS1lYWNoLXBhcmNlbCIsIGFjdGlvbj0ic3RvcmVf
dHJ1ZSIpCiAgICBwMS5hZGRfYXJndW1lbnQoIi0tbm8tM2RlcCIsIGFjdGlvbj0ic3RvcmVfdHJ1ZSIpCiAgICBwMS5hZGRfYXJn
dW1lbnQoIi0tdmlkZW9zIiwgYWN0aW9uPSJhcHBlbmQiLCBkZWZhdWx0PVtdKQogICAgcDEuYWRkX2FyZ3VtZW50KCItLW5vLXZp
ZGVvcyIsIGFjdGlvbj0ic3RvcmVfdHJ1ZSIpCiAgICBwMiA9IHN1Yi5hZGRfcGFyc2VyKCJyZW5kZXIiKQogICAgcDIuYWRkX2Fy
Z3VtZW50KCItLXdvcmsiLCByZXF1aXJlZD1UcnVlKQogICAgcDIuYWRkX2FyZ3VtZW50KCItLW91dCIpCiAgICBwMi5hZGRfYXJn
dW1lbnQoIi0td2lkdGgiLCB0eXBlPWZsb2F0LCBkZWZhdWx0PTApCiAgICBwMi5hZGRfYXJndW1lbnQoIi0tY29sb3IiLCBkZWZh
dWx0PSJGRjAwMDAiKQogICAgc3ViLmFkZF9wYXJzZXIoInZlcnNpb24iKQogICAgc3ViLmFkZF9wYXJzZXIoImNoZWNrcmF3IikK
ICAgIGEgPSBhcC5wYXJzZV9hcmdzKGFyZ3YpCiAgICBmb3IgayBpbiAoInBob3RvcyIsICJib3VuZGFyeSIsICJ3b3JrIiwgImpv
YiIsICJvdXQiKToKICAgICAgICBpZiBnZXRhdHRyKGEsIGssIE5vbmUpOgogICAgICAgICAgICBzZXRhdHRyKGEsIGssIG9zLnBh
dGguYWJzcGF0aChnZXRhdHRyKGEsIGspKSkKICAgIGlmIGdldGF0dHIoYSwgInZpZGVvcyIsIE5vbmUpOgogICAgICAgIGEudmlk
ZW9zID0gW29zLnBhdGguYWJzcGF0aCh2KSBmb3IgdiBpbiBhLnZpZGVvcyBpZiB2XQogICAgcmV0dXJuIGEKCgpkZWYgbWFpbihh
cmd2KToKICAgIGEgPSBwYXJzZShhcmd2KQogICAgdHJ5OgogICAgICAgIGlmIGEuY21kID09ICJwcmVwYXJlIjoKICAgICAgICAg
ICAgY21kX3ByZXBhcmUoYSkKICAgICAgICBlbGlmIGEuY21kID09ICJyZW5kZXIiOgogICAgICAgICAgICBjbWRfcmVuZGVyKGEp
CiAgICAgICAgZWxpZiBhLmNtZCA9PSAidmVyc2lvbiI6CiAgICAgICAgICAgIHNheShfX3ZlcnNpb25fXykKICAgICAgICBlbGlm
IGEuY21kID09ICJjaGVja3JhdyI6CiAgICAgICAgICAgIGlmIGhhdmVfcmF3cHkoKToKICAgICAgICAgICAgICAgIGltcG9ydCBy
YXdweQogICAgICAgICAgICAgICAgc2F5KCJSQVdQWV9PSyAlcyIgJSByYXdweS5fX3ZlcnNpb25fXykKICAgICAgICAgICAgZWxz
ZToKICAgICAgICAgICAgICAgIHNheSgiUkFXUFlfTUlTU0lORyIpCiAgICAgICAgICAgIGZmID0gZmluZF9mZm1wZWcoKQogICAg
ICAgICAgICBzYXkoKCJGRk1QRUdfT0sgIiArIGZmKSBpZiBmZiBlbHNlICJGRk1QRUdfTUlTU0lORyIpCiAgICAgICAgICAgIHNh
eSgiUFlUSE9OICVkLiVkIG51bXB5ICVzIGdkYWwgJXMiICUgKHN5cy52ZXJzaW9uX2luZm9bMF0sIHN5cy52ZXJzaW9uX2luZm9b
MV0sIG5wLl9fdmVyc2lvbl9fLCBnZGFsLl9fdmVyc2lvbl9fKSkKICAgICAgICBlbHNlOgogICAgICAgICAgICByYWlzZSBTdG9w
KCJVc2UgcHJlcGFyZSBvciByZW5kZXIuIikKICAgIGV4Y2VwdCBTdG9wIGFzIGV4OgogICAgICAgIHNheSgiU1RPUFBFRDogIiAr
IHN0cihleCkpCiAgICAgICAgcmV0dXJuIDEKICAgIHJldHVybiAwCgoKaWYgX19uYW1lX18gPT0gIl9fbWFpbl9fIjoKICAgIHN5
cy5leGl0KG1haW4oc3lzLmFyZ3ZbMTpdKSkK
'@

$CheckWindowCs = @'
// Parcel Overlay check window: shows each photo (and one frame of each video) with the boundary, lets you drag the line onto the property line.
// C# 5 only (Windows PowerShell 5.1 compiles it with Add-Type). The projection maths matches parcel_overlay.py.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Windows.Forms;

namespace NovakParcelOverlay
{
    public class Photo
    {
        public string Name;
        public string Preview;
        public double PreviewScale;   // preview pixels per full-size pixel
        public int W, H;
        public double Fx, Fy, Cx, Cy, K1, K2, K3, P1, P2, RLim;
        public string Method;
        public string RingsFile;
        public bool Warp;             // the DNG's own lens-distortion correction (WarpRectilinear), as in parcel_overlay.py
        public double Kr0, Kr1, Kr2, Kr3, Kt0, Kt1, WCx, WCy, W3, H3, Ox, Oy;
        public double Pan, Tilt, Roll;
        public double Scale = 1;      // size nudge: multiplies the focal length, as in parcel_overlay.py
        public bool IsVideo;
        public bool Skip;
        public bool Touched;
        public List<double[]> Rings = new List<double[]>();

        public void Load()
        {
            Rings.Clear();
            using (BinaryReader r = new BinaryReader(File.OpenRead(RingsFile)))
            {
                int n = r.ReadInt32();
                for (int i = 0; i < n; i++)
                {
                    int k = r.ReadInt32();
                    double[] a = new double[k * 3];
                    for (int j = 0; j < k * 3; j++) a[j] = r.ReadDouble();
                    Rings.Add(a);
                }
            }
        }
    }

    public static class Projector
    {
        const double Near = 0.5;
        const double NormStep = 0.004;

        static double[,] Delta(double pan, double tilt, double roll)
        {
            double a = pan * Math.PI / 180, b = tilt * Math.PI / 180, g = roll * Math.PI / 180;
            double[,] ry = { { Math.Cos(a), 0, Math.Sin(a) }, { 0, 1, 0 }, { -Math.Sin(a), 0, Math.Cos(a) } };
            double[,] rx = { { 1, 0, 0 }, { 0, Math.Cos(b), -Math.Sin(b) }, { 0, Math.Sin(b), Math.Cos(b) } };
            double[,] rz = { { Math.Cos(g), -Math.Sin(g), 0 }, { Math.Sin(g), Math.Cos(g), 0 }, { 0, 0, 1 } };
            return Mul(Mul(ry, rx), rz);
        }

        static double[,] Mul(double[,] a, double[,] b)
        {
            double[,] c = new double[3, 3];
            for (int i = 0; i < 3; i++)
                for (int j = 0; j < 3; j++)
                    c[i, j] = a[i, 0] * b[0, j] + a[i, 1] * b[1, j] + a[i, 2] * b[2, j];
            return c;
        }

        static void Distort(Photo p, double x, double y, out double u, out double v)
        {
            double r2 = x * x + y * y;
            double rad = 1 + p.K1 * r2 + p.K2 * r2 * r2 + p.K3 * r2 * r2 * r2;
            double xd = x * rad + 2 * p.P1 * x * y + p.P2 * (r2 + 2 * x * x);
            double yd = y * rad + p.P1 * (r2 + 2 * y * y) + 2 * p.P2 * x * y;
            u = p.Fx * p.Scale * xd + p.Cx;
            v = p.Fy * p.Scale * yd + p.Cy;
            if (p.Warp) WarpInverse(p, ref u, ref v);
        }

        static void WarpForward(Photo p, double xd, double yd, out double sx, out double sy)
        {
            double ccx = p.WCx * p.W3, ccy = p.WCy * p.H3, m = 0;
            double[] cxs = { 0, p.W3 }, cys = { 0, p.H3 };
            foreach (double a in cxs) foreach (double b in cys) m = Math.Max(m, Math.Sqrt((ccx - a) * (ccx - a) + (ccy - b) * (ccy - b)));
            double dx = (xd - ccx) / m, dy = (yd - ccy) / m, r2 = dx * dx + dy * dy;
            double f = p.Kr0 + r2 * (p.Kr1 + r2 * (p.Kr2 + r2 * p.Kr3));
            double tx = dx * f + p.Kt0 * 2 * dx * dy + p.Kt1 * (r2 + 2 * dx * dx);
            double ty = dy * f + p.Kt1 * 2 * dx * dy + p.Kt0 * (r2 + 2 * dy * dy);
            sx = ccx + m * tx; sy = ccy + m * ty;
        }

        static void WarpInverse(Photo p, ref double u, ref double v)
        {
            double sx = u + 0.5 + p.Ox, sy = v + 0.5 + p.Oy, x = sx, y = sy, fx, fy;
            for (int i = 0; i < 12; i++) { WarpForward(p, x, y, out fx, out fy); x += sx - fx; y += sy - fy; }
            u = x - 0.5 - p.Ox; v = y - 0.5 - p.Oy;
        }

        static bool Clip(double x0, double y0, double x1, double y1, double[] rect, out double t0, out double t1)
        {
            t0 = 0; t1 = 1;
            double dx = x1 - x0, dy = y1 - y0;
            double[] ps = { -dx, dx, -dy, dy };
            double[] qs = { x0 - rect[0], rect[1] - x0, y0 - rect[2], rect[3] - y0 };
            for (int i = 0; i < 4; i++)
            {
                double p = ps[i], q = qs[i];
                if (p == 0) { if (q < 0) return false; }
                else
                {
                    double t = q / p;
                    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
                    else { if (t < t0) return false; if (t < t1) t1 = t; }
                }
            }
            return true;
        }

        // Pixel polylines (full-size pixel coordinates) for the photo at its current nudge.
        public static List<List<PointF>> Project(Photo p)
        {
            List<List<PointF>> lines = new List<List<PointF>>();
            double[,] R = Delta(p.Pan, p.Tilt, p.Roll);
            double pad = 0.15;
            double fx = p.Fx * p.Scale, fy = p.Fy * p.Scale;
            double[] rect = { -(p.Cx + pad * p.W) / fx, (p.W - p.Cx + pad * p.W) / fx, -(p.Cy + pad * p.H) / fy, (p.H - p.Cy + pad * p.H) / fy };
            foreach (double[] ring in p.Rings)
            {
                int n = ring.Length / 3;
                double[] P = new double[ring.Length];
                for (int i = 0; i < n; i++)
                {
                    double x = ring[3 * i], y = ring[3 * i + 1], z = ring[3 * i + 2];
                    // row vector times R (same as numpy: P @ Rd)
                    P[3 * i] = x * R[0, 0] + y * R[1, 0] + z * R[2, 0];
                    P[3 * i + 1] = x * R[0, 1] + y * R[1, 1] + z * R[2, 1];
                    P[3 * i + 2] = x * R[0, 2] + y * R[1, 2] + z * R[2, 2];
                }
                List<PointF> cur = new List<PointF>();
                for (int i = 0; i < n; i++)
                {
                    int j = (i + 1) % n;
                    double ax = P[3 * i], ay = P[3 * i + 1], az = P[3 * i + 2];
                    double bx = P[3 * j], by = P[3 * j + 1], bz = P[3 * j + 2];
                    if (az < Near && bz < Near) { Flush(lines, ref cur); continue; }
                    double ta = 0, tb = 1;
                    if (az < Near) ta = (Near - az) / (bz - az);
                    if (bz < Near) tb = (Near - az) / (bz - az);
                    double Ax = ax + (bx - ax) * ta, Ay = ay + (by - ay) * ta, Az = az + (bz - az) * ta;
                    double Bx = ax + (bx - ax) * tb, By = ay + (by - ay) * tb, Bz = az + (bz - az) * tb;
                    double x0 = Ax / Az, y0 = Ay / Az, x1 = Bx / Bz, y1 = By / Bz;
                    double s0, s1;
                    if (!Clip(x0, y0, x1, y1, rect, out s0, out s1)) { Flush(lines, ref cur); continue; }
                    double sx = x0 + (x1 - x0) * s0, sy = y0 + (y1 - y0) * s0;
                    double ex = x0 + (x1 - x0) * s1, ey = y0 + (y1 - y0) * s1;
                    bool brokeStart = ta > 0 || s0 > 0;
                    if (brokeStart) Flush(lines, ref cur);
                    int k = Math.Max(1, (int)Math.Ceiling(Math.Sqrt((ex - sx) * (ex - sx) + (ey - sy) * (ey - sy)) / NormStep));
                    for (int m = (cur.Count == 0 ? 0 : 1); m <= k; m++)
                    {
                        double t = (double)m / k;
                        double xx = sx + (ex - sx) * t, yy = sy + (ey - sy) * t;
                        if (Math.Sqrt(xx * xx + yy * yy) > p.RLim) { Flush(lines, ref cur); continue; }
                        double u, v;
                        Distort(p, xx, yy, out u, out v);
                        cur.Add(new PointF((float)u, (float)v));
                    }
                    if (tb < 1 || s1 < 1) Flush(lines, ref cur);
                }
                Flush(lines, ref cur);
            }
            return lines;
        }

        static void Flush(List<List<PointF>> lines, ref List<PointF> cur)
        {
            if (cur.Count > 1) lines.Add(cur);
            cur = new List<PointF>();
        }
    }

    public class View : Panel
    {
        public View() { DoubleBuffered = true; ResizeRedraw = true; }
    }

    public class CheckForm : Form
    {
        public List<Photo> Photos;
        public bool Accepted;
        int idx;
        Image img;
        View view;
        Label title, info, help;
        Button back, next, reset, skip, cancel;
        float zoom = 1f;          // 1 = whole photo fits
        PointF center;            // preview pixel at the middle of the view
        Point lastMouse;
        bool dragLine, dragView;
        Color lineColor;

        public CheckForm(List<Photo> photos, string appName, Icon icon, Color color)
        {
            Photos = photos;
            lineColor = color;
            Text = appName + " - check the line";
            if (icon != null) Icon = icon;
            StartPosition = FormStartPosition.CenterScreen;
            Rectangle wa = Screen.PrimaryScreen.WorkingArea;
            Size = new Size(Math.Min(1500, wa.Width - 40), Math.Min(1000, wa.Height - 40));
            MinimumSize = new Size(900, 600);
            Font = new Font("Segoe UI", 9.5f);
            KeyPreview = true;

            Panel bottom = new Panel();
            bottom.Dock = DockStyle.Bottom;
            bottom.Height = 118;
            Controls.Add(bottom);

            view = new View();
            view.Dock = DockStyle.Fill;
            view.BackColor = Color.FromArgb(30, 30, 30);
            view.Paint += OnPaintView;
            view.MouseDown += OnDown;
            view.MouseMove += OnMove;
            view.MouseUp += delegate { dragLine = false; dragView = false; view.Cursor = Cursors.Default; };
            view.MouseWheel += OnWheel;
            view.MouseEnter += delegate { view.Focus(); };
            Controls.Add(view);
            view.BringToFront();

            title = new Label();
            title.Font = new Font("Segoe UI Semibold", 11f);
            title.Location = new Point(12, 8);
            title.Size = new Size(900, 24);
            bottom.Controls.Add(title);

            info = new Label();
            info.Location = new Point(12, 34);
            info.Size = new Size(900, 22);
            info.ForeColor = Color.DimGray;
            bottom.Controls.Add(info);

            help = new Label();
            help.Location = new Point(12, 58);
            help.Size = new Size(900, 54);
            bottom.Controls.Add(help);

            back = MakeButton(bottom, "Back", 110);
            reset = MakeButton(bottom, "Reset Line", 110);
            skip = MakeButton(bottom, "Leave Out", 110);
            next = MakeButton(bottom, "Next Photo", 170);
            cancel = MakeButton(bottom, "Cancel", 90);
            bottom.Resize += delegate { LayoutButtons(bottom); };
            LayoutButtons(bottom);

            back.Click += delegate { Show(idx - 1); };
            reset.Click += delegate { Photos[idx].Pan = 0; Photos[idx].Tilt = 0; Photos[idx].Roll = 0; Photos[idx].Scale = 1; Photos[idx].Touched = true; Refresh2(); };
            skip.Click += delegate { Photos[idx].Skip = !Photos[idx].Skip; Refresh2(); };
            next.Click += delegate
            {
                if (idx < Photos.Count - 1) Show(idx + 1);
                else { Accepted = true; Close(); }
            };
            cancel.Click += delegate { Accepted = false; Close(); };
            FormClosed += delegate { if (img != null) img.Dispose(); };
            Show(0);
        }

        Button MakeButton(Panel host, string text, int w)
        {
            Button b = new Button();
            b.Text = text;
            b.Size = new Size(w, 34);
            b.TabStop = false;
            host.Controls.Add(b);
            return b;
        }

        void LayoutButtons(Panel host)
        {
            int x = host.ClientSize.Width - 12;
            Button[] order = { cancel, next, skip, reset, back };
            foreach (Button b in order)
            {
                x -= b.Width;
                b.Location = new Point(x, 70);
                x -= 8;
            }
            int textW = Math.Max(300, host.ClientSize.Width - 24);
            title.Width = textW; info.Width = textW;
            help.Width = Math.Max(300, back.Left - 24);
        }

        void Show(int i)
        {
            if (i < 0 || i >= Photos.Count) return;
            idx = i;
            if (img != null) { img.Dispose(); img = null; }
            using (FileStream fs = File.OpenRead(Photos[i].Preview)) { img = Image.FromStream(fs); }
            zoom = 1f;
            center = new PointF(img.Width / 2f, img.Height / 2f);
            Refresh2();
        }

        void Refresh2()
        {
            Photo p = Photos[idx];
            int nPhotos = 0, nVideos = 0, myNum = 0;
            for (int i = 0; i < Photos.Count; i++)
            {
                if (Photos[i].IsVideo) { nVideos++; if (i == idx) myNum = nVideos; }
                else { nPhotos++; if (i == idx) myNum = nPhotos; }
            }
            title.Text = string.Format("{0} {1} of {2}:  {3}{4}", p.IsVideo ? "Video" : "Photo", myNum, p.IsVideo ? nVideos : nPhotos, p.Name, p.Skip ? "   (left out)" : "");
            bool none = p.Pan == 0 && p.Tilt == 0 && p.Roll == 0 && p.Scale == 1;
            string nudge = none ? "no nudge" :
                string.Format("nudged {0:0.00}° across, {1:0.00}° up/down, {2:0.00}° turn, size {3:+0.0;-0.0;0.0}%", -p.Pan, p.Tilt, p.Roll, (p.Scale - 1) * 100);
            info.Text = p.Method + "   " + nudge;
            help.Text = "Line off the property line? Drag it with the left mouse button, or use the arrow keys (Shift: bigger steps).\r\nQ and E turn it. [ and ] make it smaller or bigger. Mouse wheel zooms in; drag with the right button to look around." +
                (p.IsVideo ? "\r\nThis is one frame of the video: your nudge is used for every frame." : "");
            back.Enabled = idx > 0;
            skip.Text = p.Skip ? "Put Back In" : "Leave Out";
            if (idx < Photos.Count - 1) next.Text = Photos[idx + 1].IsVideo ? "Next Video" : "Next Photo";
            else next.Text = nVideos > 0 ? "Make the Copies" : "Make the Photos";
            view.Invalidate();
        }

        float BaseScale()
        {
            if (img == null) return 1f;
            return Math.Min((float)view.ClientSize.Width / img.Width, (float)view.ClientSize.Height / img.Height);
        }

        // preview pixel -> screen
        PointF ToScreen(float px, float py)
        {
            float s = BaseScale() * zoom;
            return new PointF(view.ClientSize.Width / 2f + (px - center.X) * s, view.ClientSize.Height / 2f + (py - center.Y) * s);
        }

        void OnPaintView(object sender, PaintEventArgs e)
        {
            if (img == null) return;
            Graphics g = e.Graphics;
            g.InterpolationMode = zoom > 2 ? InterpolationMode.Bilinear : InterpolationMode.HighQualityBicubic;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            PointF tl = ToScreen(0, 0);
            float s = BaseScale() * zoom;
            g.DrawImage(img, tl.X, tl.Y, img.Width * s, img.Height * s);
            g.SetClip(new RectangleF(tl.X, tl.Y, img.Width * s, img.Height * s));
            Photo p = Photos[idx];
            if (p.Skip)
            {
                using (Brush b = new SolidBrush(Color.FromArgb(140, 0, 0, 0))) g.FillRectangle(b, view.ClientRectangle);
                TextRenderer.DrawText(g, p.IsVideo ? "Left out: no copy will be made of this video" : "Left out: no copy will be made of this photo", new Font("Segoe UI", 14f), new Point(20, 20), Color.White);
                return;
            }
            List<List<PointF>> lines = Projector.Project(p);
            float k = (float)p.PreviewScale;
            float w = Math.Max(2f, Math.Min(6f, 2.2f * zoom));
            using (Pen shadow = new Pen(Color.FromArgb(150, 0, 0, 0), w * 2.2f))
            using (Pen pen = new Pen(lineColor, w))
            {
                shadow.LineJoin = LineJoin.Round; pen.LineJoin = LineJoin.Round;
                shadow.StartCap = LineCap.Round; shadow.EndCap = LineCap.Round;
                pen.StartCap = LineCap.Round; pen.EndCap = LineCap.Round;
                List<PointF[]> scr = new List<PointF[]>();
                foreach (List<PointF> ln in lines)
                {
                    PointF[] a = new PointF[ln.Count];
                    for (int i = 0; i < ln.Count; i++) a[i] = ToScreen(ln[i].X * k, ln[i].Y * k);
                    scr.Add(a);
                }
                foreach (PointF[] a in scr) g.DrawLines(shadow, a);
                foreach (PointF[] a in scr) g.DrawLines(pen, a);
            }
            g.ResetClip();
            if (lines.Count == 0)
                TextRenderer.DrawText(g, p.IsVideo ? "The boundary isn't in view in this frame of the video." : "The boundary isn't in this photo's view.", new Font("Segoe UI", 13f), new Point(20, 20), Color.White);
        }

        void OnDown(object sender, MouseEventArgs e)
        {
            lastMouse = e.Location;
            if (e.Button == MouseButtons.Left && !Photos[idx].Skip) { dragLine = true; view.Cursor = Cursors.SizeAll; }
            else if (e.Button == MouseButtons.Right || e.Button == MouseButtons.Middle) { dragView = true; view.Cursor = Cursors.Hand; }
        }

        void OnMove(object sender, MouseEventArgs e)
        {
            int dx = e.X - lastMouse.X, dy = e.Y - lastMouse.Y;
            if (dx == 0 && dy == 0) return;
            lastMouse = e.Location;
            float s = BaseScale() * zoom;
            if (dragLine)
            {
                double full = 1.0 / (s * Photos[idx].PreviewScale);
                MoveLine(dx * full, dy * full);
            }
            else if (dragView)
            {
                center = new PointF(center.X - dx / s, center.Y - dy / s);
                view.Invalidate();
            }
        }

        void OnWheel(object sender, MouseEventArgs e)
        {
            if (img == null) return;
            float s0 = BaseScale() * zoom;
            PointF under = new PointF(center.X + (e.X - view.ClientSize.Width / 2f) / s0, center.Y + (e.Y - view.ClientSize.Height / 2f) / s0);
            zoom = Math.Max(1f, Math.Min(12f, zoom * (e.Delta > 0 ? 1.25f : 0.8f)));
            float s1 = BaseScale() * zoom;
            center = new PointF(under.X - (e.X - view.ClientSize.Width / 2f) / s1, under.Y - (e.Y - view.ClientSize.Height / 2f) / s1);
            if (zoom == 1f) center = new PointF(img.Width / 2f, img.Height / 2f);
            view.Invalidate();
        }

        // Moves the line by (dx, dy) full-size pixels: turns the camera about its own axes.
        public void MoveLine(double dx, double dy)
        {
            Photo p = Photos[idx];
            p.Pan -= Math.Atan(dx / (p.Fx * p.Scale)) * 180 / Math.PI;
            p.Tilt += Math.Atan(dy / (p.Fy * p.Scale)) * 180 / Math.PI;
            p.Touched = true;
            Refresh2();
        }

        // Size nudge: makes the boundary smaller or bigger (the lens's field of view), kept between 70% and 140%.
        void SizeLine(double f)
        {
            Photo p = Photos[idx];
            p.Scale = Math.Max(0.7, Math.Min(1.4, p.Scale * f));
            p.Touched = true;
            Refresh2();
        }

        protected override bool ProcessCmdKey(ref Message msg, Keys keyData)
        {
            Keys key = keyData & Keys.KeyCode;
            bool big = (keyData & Keys.Shift) == Keys.Shift;
            // one screen pixel per press (Shift: ten), whatever the zoom
            double stepPx = (big ? 10 : 1) / (BaseScale() * zoom * Photos[idx].PreviewScale);
            double stepRoll = big ? 0.5 : 0.05;
            if (Photos[idx].Skip) return base.ProcessCmdKey(ref msg, keyData);
            switch (key)
            {
                case Keys.Left: MoveLine(-stepPx, 0); return true;
                case Keys.Right: MoveLine(stepPx, 0); return true;
                case Keys.Up: MoveLine(0, -stepPx); return true;
                case Keys.Down: MoveLine(0, stepPx); return true;
                case Keys.Q: Photos[idx].Roll += stepRoll; Photos[idx].Touched = true; Refresh2(); return true;
                case Keys.E: Photos[idx].Roll -= stepRoll; Photos[idx].Touched = true; Refresh2(); return true;
                case Keys.OemOpenBrackets: SizeLine(big ? 0.99 : 0.998); return true;
                case Keys.OemCloseBrackets: SizeLine(big ? 1.01 : 1.002); return true;
            }
            return base.ProcessCmdKey(ref msg, keyData);
        }
    }
}
'@

# ---------------------------------------------------------------- install (*automated*)
function Get-PowerShellExe { return (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe') }
function Get-ShortcutPath { return (Join-Path ([Environment]::GetFolderPath('Desktop')) "$AppName.lnk") }

function Write-Icon {
  [IO.File]::WriteAllBytes($IconPath, [Convert]::FromBase64String(($IconBase64 -replace '\s', '')))
}

function New-DesktopShortcut {
  $lnk = Get-ShortcutPath
  $sh = New-Object -ComObject WScript.Shell
  $sc = $sh.CreateShortcut($lnk)
  $sc.TargetPath = Get-PowerShellExe
  $sc.Arguments = ('-NoProfile -ExecutionPolicy Bypass -File "{0}"' -f $Installed)
  $sc.WorkingDirectory = $Tools
  $sc.IconLocation = "$IconPath,0"
  $sc.Description = 'Draw the parcel boundary on aerial photos and videos: pick the job, or drop the Aerials folder on this icon'
  $sc.Save()
  return $lnk
}

function Install-Engine {
  if (-not (Test-Path -LiteralPath $EngineDir)) { New-Item -ItemType Directory -Path $EngineDir -Force | Out-Null }
  [IO.File]::WriteAllBytes($EngineFile, [Convert]::FromBase64String(($EngineBase64 -replace '\s', '')))
  try { Unblock-File -LiteralPath $EngineFile } catch {}
  Set-Content -LiteralPath (Join-Path $EngineDir 'version.txt') -Value $Version -Encoding ASCII
  Write-Host ("Engine: {0}" -f $EngineDir) -ForegroundColor Green
}

function Test-EngineCurrent {
  $v = Join-Path $EngineDir 'version.txt'
  if (-not (Test-Path -LiteralPath $v) -or -not (Test-Path -LiteralPath $EngineFile)) { return $false }
  return ((Get-Content -LiteralPath $v -Raw).Trim() -eq $Version)
}

function Install-Self {
  if (-not (Test-Path -LiteralPath $Tools)) { New-Item -ItemType Directory -Path $Tools -Force | Out-Null }
  $here = $PSCommandPath
  if ($here) { try { Unblock-File -LiteralPath $here } catch {} }
  if ($here -and -not [string]::Equals($here, $Installed, [StringComparison]::OrdinalIgnoreCase)) {
    Copy-Item -LiteralPath $here -Destination $Installed -Force
  }
  try { Unblock-File -LiteralPath $Installed } catch {}
  Write-Icon
  $lnk = New-DesktopShortcut
  Write-Host ("Installed to {0}" -f $Installed) -ForegroundColor Green
  Write-Host ("Desktop shortcut: {0}" -f (Split-Path $lnk -Leaf)) -ForegroundColor Green
  Install-Engine
  Write-Host ''
}

# ---------------------------------------------------------------- helpers
function Find-QgisPython {
  $c = @()
  $bases = @()
  foreach ($pf in @($env:ProgramFiles, ${env:ProgramFiles(x86)})) {
    if ($pf -and (Test-Path -LiteralPath $pf)) { $bases += @(Get-ChildItem -LiteralPath $pf -Directory -Filter 'QGIS*' -ErrorAction SilentlyContinue) }
  }
  foreach ($o in @('C:\OSGeo4W', 'C:\OSGeo4W64')) { if (Test-Path -LiteralPath $o) { $bases += Get-Item -LiteralPath $o } }
  foreach ($b in $bases) {
    foreach ($bat in @('python-qgis-ltr.bat', 'python-qgis.bat')) {
      $p = Join-Path $b.FullName "bin\$bat"
      if (Test-Path -LiteralPath $p) { $c += [pscustomobject]@{ Path = $p; When = (Get-Item -LiteralPath $p).LastWriteTime } }
    }
  }
  if ($c.Count -eq 0) { throw "Can't find QGIS (python-qgis.bat). The engine runs on the Python that comes with QGIS." }
  return ($c | Sort-Object When -Descending | Select-Object -First 1).Path
}

function Get-Jobs {
  if (-not (Test-Path -LiteralPath $Active)) { return @() }
  $list = foreach ($j in @(Get-ChildItem -LiteralPath $Active -Directory -ErrorAction SilentlyContinue)) {
    $when = $j.LastWriteTime
    foreach ($k in @(Get-ChildItem -LiteralPath $j.FullName -Directory -ErrorAction SilentlyContinue)) { if ($k.LastWriteTime -gt $when) { $when = $k.LastWriteTime } }
    [pscustomobject]@{ Dir = $j; When = $when }
  }
  return @($list | Sort-Object When -Descending)
}

function Resolve-JobDir([string]$p) {
  $item = Get-Item -LiteralPath $p
  $d = if ($item.PSIsContainer) { $item } else { $item.Directory }
  $top = $null
  $cur = $d
  while ($cur) {
    if ($cur.Parent -and [string]::Equals($cur.Parent.FullName.TrimEnd('\'), $Active.TrimEnd('\'), [StringComparison]::OrdinalIgnoreCase)) { return $cur }
    if ($cur.Name -match '^\d{2}-\d{3,4}(_|\s|-|$)') { $top = $cur }
    $cur = $cur.Parent
  }
  return $top
}

function Find-JobByNumber([string]$n) {
  if (-not (Test-Path -LiteralPath $Active)) { return $null }
  $hit = @(Get-ChildItem -LiteralPath $Active -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -eq $n -or ($_.Name -split '[_ ]')[0] -eq $n })
  if ($hit.Count -eq 0) { return $null }
  return $hit[0]
}

function Test-HasPhotos([string]$dir) {
  if (-not $dir -or -not (Test-Path -LiteralPath $dir -PathType Container)) { return $false }
  return (@(Get-ChildItem -LiteralPath $dir -File -ErrorAction SilentlyContinue | Where-Object { $PhotoExt -contains $_.Extension.ToLower() }).Count -gt 0)
}

function Count-Files([string]$dir, [string[]]$exts) {
  if (-not $dir -or -not (Test-Path -LiteralPath $dir -PathType Container)) { return 0 }
  return @(Get-ChildItem -LiteralPath $dir -File -ErrorAction SilentlyContinue | Where-Object { ($exts -contains $_.Extension.ToLower()) -and ($_.Name -notmatch '(?i)\.part\.') }).Count
}

function Test-HasVideos([string]$dir) { return ((Count-Files $dir $VideoExt) -gt 0) }

function Test-HasMedia([string]$dir) { return ((Test-HasPhotos $dir) -or (Test-HasVideos $dir)) }

function Find-AerialsFolder([string]$jobDir) {
  # <job>\02_Processing\Aerials first, then any folder named Aerials in the job that holds photos or videos.
  if (-not $jobDir) { return $null }
  foreach ($proc in @(Get-ChildItem -LiteralPath $jobDir -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)process' })) {
    $a = @(Get-ChildItem -LiteralPath $proc.FullName -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)^aerials?$' })
    foreach ($x in $a) { if (Test-HasMedia $x.FullName) { return $x.FullName } }
  }
  $all = @(Get-ChildItem -LiteralPath $jobDir -Directory -Recurse -Depth 3 -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)^aerials?$' })
  foreach ($x in $all) { if (Test-HasMedia $x.FullName) { return $x.FullName } }
  return $null
}

function Find-VideoFolder([string]$jobDir) {
  # <job>\02_Processing\Video (or Videos) when it holds videos.
  if (-not $jobDir) { return $null }
  foreach ($proc in @(Get-ChildItem -LiteralPath $jobDir -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)process' })) {
    $a = @(Get-ChildItem -LiteralPath $proc.FullName -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)^videos?$' })
    foreach ($x in $a) { if (Test-HasVideos $x.FullName) { return $x.FullName } }
  }
  return $null
}

function Get-BoundaryFiles([string]$jobDir) {
  # Boundary-looking files in the job, best first: in a Planning folder with parcel/boundary in the name, then other names, newest first.
  if (-not $jobDir -or -not (Test-Path -LiteralPath $jobDir)) { return @() }
  $found = New-Object System.Collections.Generic.List[object]
  $queue = New-Object System.Collections.Generic.Queue[object]
  $queue.Enqueue([pscustomobject]@{ Dir = $jobDir; Depth = 0 })
  while ($queue.Count -gt 0) {
    $it = $queue.Dequeue()
    foreach ($e in @(Get-ChildItem -LiteralPath $it.Dir -Force -ErrorAction SilentlyContinue)) {
      if ($e.PSIsContainer) {
        if ($it.Depth -lt 4 -and ($SkipDirs -notcontains $e.Name.ToLower()) -and -not $e.Name.StartsWith('.')) {
          $queue.Enqueue([pscustomobject]@{ Dir = $e.FullName; Depth = $it.Depth + 1 })
        }
        continue
      }
      if ($VectorExt -notcontains $e.Extension.ToLower()) { continue }
      $named = $e.BaseName -match $BoundaryName
      if ($e.BaseName -match $NotBoundary -and -not $named) { continue }
      $planning = $e.DirectoryName -match '\\0\d_Planning(\\|$)'
      $score = 3
      if ($named -and $planning) { $score = 0 } elseif ($named) { $score = 1 } elseif ($planning) { $score = 2 }
      $found.Add([pscustomobject]@{ File = $e; Score = $score; Rel = $e.FullName.Substring($jobDir.TrimEnd('\').Length).TrimStart('\') })
    }
  }
  return @($found | Sort-Object Score, @{ Expression = { $_.File.LastWriteTime }; Descending = $true })
}

function Ask-PhotosFolder {
  # YOU: which folder of pictures to mark. Starts where you picked last time, else in 01_Active.
  $mem = Join-Path $env:LOCALAPPDATA 'NovakGS\Parcel Overlay\last pictures folder.txt'
  $start = $null
  if (Test-Path -LiteralPath $mem) { $start = (Get-Content -LiteralPath $mem -Raw -ErrorAction SilentlyContinue) }
  if ($start) { $start = $start.Trim() }
  if (-not $start -or -not (Test-Path -LiteralPath $start -PathType Container)) { $start = if (Test-Path -LiteralPath $Active) { $Active } else { $Root } }
  $owner = New-Object System.Windows.Forms.Form
  $owner.TopMost = $true
  $owner.ShowInTaskbar = $false
  $owner.StartPosition = 'CenterScreen'
  $owner.Size = New-Object System.Drawing.Size(1, 1)
  $owner.Opacity = 0
  $owner.Show()
  try {
    while ($true) {
      $d = New-Object System.Windows.Forms.FolderBrowserDialog
      $d.Description = 'Which folder of pictures should Parcel Overlay mark? (photos and any videos in it)'
      $d.ShowNewFolderButton = $false
      $d.SelectedPath = $start
      if ($d.ShowDialog($owner) -ne [System.Windows.Forms.DialogResult]::OK) { return $null }
      $p = $d.SelectedPath
      if (Test-HasMedia $p) {
        try {
          New-Item -ItemType Directory -Force -Path (Split-Path $mem -Parent) | Out-Null
          Set-Content -LiteralPath $mem -Value $p -Encoding UTF8
        } catch { }
        return $p
      }
      [void][System.Windows.Forms.MessageBox]::Show($owner, ("There are no photos (DNG or JPG) or videos (MP4 or MOV) in`r`n{0}`r`n`r`nPick another folder." -f $p), $AppName)
      $start = $p
    }
  } finally { $owner.Close(); $owner.Dispose() }
}

function Pick-JobAndBoundary($preJob, $prePhotos, $preVideos) {
  # YOU: one window. Left, the job (newest first). Right, its boundary files (best guess picked) and the photos folder.
  $jobs = New-Object System.Collections.Generic.List[string]
  foreach ($j in @(Get-Jobs)) { $jobs.Add($j.Dir.FullName) }
  if ($preJob) {
    $i = -1
    for ($k = 0; $k -lt $jobs.Count; $k++) { if ([string]::Equals($jobs[$k], $preJob, [StringComparison]::OrdinalIgnoreCase)) { $i = $k } }
    if ($i -ge 0) { $jobs.RemoveAt($i) }
    $jobs.Insert(0, $preJob)
  }
  $script:pick = $null
  $script:bList = @()
  $script:photoDir = $null
  $script:photoFixed = $false
  $script:videoDir = $null
  $script:videoFixed = $false
  if ($prePhotos) {
    # the folder you picked stays as it is, whichever job is clicked
    $script:photoDir = $prePhotos
    $script:photoFixed = $true
    $script:videoDir = $preVideos
    $script:videoFixed = $true
  }

  $f = New-Object System.Windows.Forms.Form
  $f.Text = $AppName
  $f.StartPosition = 'CenterScreen'
  $f.ClientSize = New-Object System.Drawing.Size(880, 500)
  $f.FormBorderStyle = 'FixedDialog'
  $f.MaximizeBox = $false
  $f.MinimizeBox = $false
  $f.TopMost = $true
  $f.Font = New-Object System.Drawing.Font('Segoe UI', 9.5)
  if (Test-Path -LiteralPath $IconPath) { try { $f.Icon = New-Object System.Drawing.Icon($IconPath) } catch {} }

  $l1 = New-Object System.Windows.Forms.Label
  $l1.Text = '1. Pick the job'
  $l1.Location = New-Object System.Drawing.Point(14, 12)
  $l1.Size = New-Object System.Drawing.Size(340, 22)
  $f.Controls.Add($l1)

  $lbJ = New-Object System.Windows.Forms.ListBox
  $lbJ.Location = New-Object System.Drawing.Point(14, 38)
  $lbJ.Size = New-Object System.Drawing.Size(340, 390)
  $lbJ.Font = New-Object System.Drawing.Font('Segoe UI', 10)
  $lbJ.IntegralHeight = $false
  foreach ($j in $jobs) { [void]$lbJ.Items.Add((Split-Path $j -Leaf)) }
  $f.Controls.Add($lbJ)

  $l2 = New-Object System.Windows.Forms.Label
  $l2.Text = '2. Check the parcel boundary (best guess is picked)'
  $l2.Location = New-Object System.Drawing.Point(370, 12)
  $l2.Size = New-Object System.Drawing.Size(496, 22)
  $f.Controls.Add($l2)

  $lbB = New-Object System.Windows.Forms.ListBox
  $lbB.Location = New-Object System.Drawing.Point(370, 38)
  $lbB.Size = New-Object System.Drawing.Size(496, 250)
  $lbB.Font = New-Object System.Drawing.Font('Segoe UI', 10)
  $lbB.IntegralHeight = $false
  $lbB.HorizontalScrollbar = $true
  $f.Controls.Add($lbB)

  $other = New-Object System.Windows.Forms.Button
  $other.Text = 'Other Boundary File...'
  $other.Location = New-Object System.Drawing.Point(370, 296)
  $other.Size = New-Object System.Drawing.Size(190, 32)
  $f.Controls.Add($other)

  $l3 = New-Object System.Windows.Forms.Label
  $l3.Text = '3. Photos and videos'
  $l3.Location = New-Object System.Drawing.Point(370, 344)
  $l3.Size = New-Object System.Drawing.Size(496, 22)
  $f.Controls.Add($l3)

  $lp = New-Object System.Windows.Forms.Label
  $lp.Location = New-Object System.Drawing.Point(370, 368)
  $lp.Size = New-Object System.Drawing.Size(496, 38)
  $lp.ForeColor = [System.Drawing.Color]::DimGray
  $f.Controls.Add($lp)

  $otherP = New-Object System.Windows.Forms.Button
  $otherP.Text = 'Other Photos Folder...'
  $otherP.Location = New-Object System.Drawing.Point(370, 408)
  $otherP.Size = New-Object System.Drawing.Size(190, 32)
  $f.Controls.Add($otherP)

  $otherV = New-Object System.Windows.Forms.Button
  $otherV.Text = 'Other Videos Folder...'
  $otherV.Location = New-Object System.Drawing.Point(568, 408)
  $otherV.Size = New-Object System.Drawing.Size(190, 32)
  $f.Controls.Add($otherV)

  $otherJob = New-Object System.Windows.Forms.Button
  $otherJob.Text = 'Other Job Folder...'
  $otherJob.Location = New-Object System.Drawing.Point(14, 450)
  $otherJob.Size = New-Object System.Drawing.Size(160, 32)
  $f.Controls.Add($otherJob)

  $ok = New-Object System.Windows.Forms.Button
  $ok.Text = 'Draw Boundary'
  $ok.Location = New-Object System.Drawing.Point(626, 450)
  $ok.Size = New-Object System.Drawing.Size(140, 32)
  $f.Controls.Add($ok)

  $cancel = New-Object System.Windows.Forms.Button
  $cancel.Text = 'Cancel'
  $cancel.Location = New-Object System.Drawing.Point(776, 450)
  $cancel.Size = New-Object System.Drawing.Size(90, 32)
  $cancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
  $f.Controls.Add($cancel)

  $showPhotos = {
    $t = ''
    if ($script:photoDir) {
      $t = ('{0}  ({1} photos, {2} videos)' -f $script:photoDir, (Count-Files $script:photoDir $PhotoExt), (Count-Files $script:photoDir $VideoExt))
    } else { $t = '(no Aerials folder with photos found: use Other Photos Folder...)' }
    if ($script:videoDir -and -not [string]::Equals($script:videoDir, $script:photoDir, [StringComparison]::OrdinalIgnoreCase)) {
      $t += ("`r`n{0}  ({1} videos)" -f $script:videoDir, (Count-Files $script:videoDir $VideoExt))
    }
    $lp.Text = $t
  }

  $fill = {
    $lbB.Items.Clear()
    $script:bList = @()
    if ($lbJ.SelectedIndex -lt 0) { return }
    $f.Cursor = [System.Windows.Forms.Cursors]::WaitCursor
    $jd = $jobs[$lbJ.SelectedIndex]
    $items = @(Get-BoundaryFiles $jd)
    $script:bList = @($items | ForEach-Object { $_.File.FullName })
    foreach ($b in $items) { [void]$lbB.Items.Add(('{0}    ({1:MMM d})' -f $b.Rel, $b.File.LastWriteTime)) }
    if (-not $script:photoFixed) { $script:photoDir = Find-AerialsFolder $jd }
    if (-not $script:videoFixed) { $script:videoDir = Find-VideoFolder $jd }
    & $showPhotos
    $f.Cursor = [System.Windows.Forms.Cursors]::Default
    if ($lbB.Items.Count -gt 0) { $lbB.SelectedIndex = 0 }
    else { [void]$lbB.Items.Add('(no boundary file found in this job: use Other Boundary File...)') }
  }
  $lbJ.Add_SelectedIndexChanged($fill)

  $other.Add_Click({
    $d = New-Object System.Windows.Forms.OpenFileDialog
    $d.Title = 'Pick the parcel boundary file'
    $d.Filter = 'Boundary files (KML, KMZ, SHP, GPKG, GeoJSON)|*.kml;*.kmz;*.shp;*.gpkg;*.geojson|All files|*.*'
    if ($lbJ.SelectedIndex -ge 0) { $d.InitialDirectory = $jobs[$lbJ.SelectedIndex] }
    if ($d.ShowDialog($f) -eq [System.Windows.Forms.DialogResult]::OK) {
      $script:bList = @($d.FileName) + @($script:bList)
      $lbB.Items.Insert(0, $d.FileName)
      if ($lbB.Items.Count -gt 1 -and "$($lbB.Items[$lbB.Items.Count - 1])".StartsWith('(no boundary')) { $lbB.Items.RemoveAt($lbB.Items.Count - 1) }
      $lbB.SelectedIndex = 0
    }
  })

  $otherP.Add_Click({
    $d = New-Object System.Windows.Forms.FolderBrowserDialog
    $d.Description = 'Pick the folder with the aerial photos (DNG or JPG)'
    $d.ShowNewFolderButton = $false
    if ($script:photoDir) { $d.SelectedPath = $script:photoDir } elseif ($lbJ.SelectedIndex -ge 0) { $d.SelectedPath = $jobs[$lbJ.SelectedIndex] }
    if ($d.ShowDialog($f) -eq [System.Windows.Forms.DialogResult]::OK) { $script:photoDir = $d.SelectedPath; $script:photoFixed = $true; & $showPhotos }
  })

  $otherV.Add_Click({
    $d = New-Object System.Windows.Forms.FolderBrowserDialog
    $d.Description = 'Pick the folder with the drone videos (MP4 or MOV)'
    $d.ShowNewFolderButton = $false
    if ($script:videoDir) { $d.SelectedPath = $script:videoDir } elseif ($script:photoDir) { $d.SelectedPath = $script:photoDir } elseif ($lbJ.SelectedIndex -ge 0) { $d.SelectedPath = $jobs[$lbJ.SelectedIndex] }
    if ($d.ShowDialog($f) -eq [System.Windows.Forms.DialogResult]::OK) { $script:videoDir = $d.SelectedPath; $script:videoFixed = $true; & $showPhotos }
  })

  $otherJob.Add_Click({
    $d = New-Object System.Windows.Forms.FolderBrowserDialog
    $d.Description = 'Pick the job folder'
    $d.ShowNewFolderButton = $false
    if (Test-Path -LiteralPath $Root) { $d.SelectedPath = $Root }
    if ($d.ShowDialog($f) -eq [System.Windows.Forms.DialogResult]::OK) {
      $jobs.Insert(0, $d.SelectedPath)
      $lbJ.Items.Insert(0, (Split-Path $d.SelectedPath -Leaf))
      $lbJ.SelectedIndex = 0
    }
  })

  $ok.Add_Click({
    if ($lbJ.SelectedIndex -lt 0) { return }
    if ($script:bList.Count -eq 0 -or $lbB.SelectedIndex -lt 0 -or $lbB.SelectedIndex -ge $script:bList.Count) {
      [void][System.Windows.Forms.MessageBox]::Show($f, 'Pick a boundary file first (or use Other Boundary File...).', $AppName)
      return
    }
    if (-not (Test-HasMedia $script:photoDir) -and -not (Test-HasVideos $script:videoDir)) {
      [void][System.Windows.Forms.MessageBox]::Show($f, 'Pick the photos folder first (Other Photos Folder...), or a videos folder (Other Videos Folder...).', $AppName)
      return
    }
    $pd = $script:photoDir
    $vd = $script:videoDir
    if (-not (Test-HasMedia $pd)) { $pd = $vd; $vd = $null }
    $script:pick = [pscustomobject]@{ Job = $jobs[$lbJ.SelectedIndex]; Boundary = $script:bList[$lbB.SelectedIndex]; Photos = $pd; Videos = $vd }
    $f.DialogResult = [System.Windows.Forms.DialogResult]::OK
    $f.Close()
  })

  $lbB.Add_DoubleClick({ $ok.PerformClick() })
  $f.CancelButton = $cancel
  if ($lbJ.Items.Count -gt 0) { $lbJ.SelectedIndex = 0 }
  [void]$f.ShowDialog()
  $f.Dispose()
  return $script:pick
}

function Write-ArgsFile([string[]]$a) {
  $p = Join-Path $env:TEMP ('parcel_overlay_args_' + [Guid]::NewGuid().ToString('N') + '.txt')
  [IO.File]::WriteAllText($p, (($a -join "`r`n") + "`r`n"), (New-Object System.Text.UTF8Encoding($false)))
  return $p
}

function Invoke-Engine([string]$py, [string[]]$argv, [switch]$Quiet) {
  $argsFile = Write-ArgsFile $argv
  $env:PYTHONUNBUFFERED = '1'
  $env:PYTHONIOENCODING = 'utf-8'
  $lines = New-Object System.Collections.Generic.List[string]
  $old = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $enc = $null
  try { $enc = [Console]::OutputEncoding; [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch {}
  & $py $EngineFile "@$argsFile" 2>&1 | ForEach-Object {
    $line = "$_"
    if ($line -match '^swig/python' -or $line -match 'FutureWarning|warnings\.warn') { return }
    $lines.Add($line)
    if ($Quiet) { return }
    if ($line -match '^STEP ') { Write-Host ('  ' + $line.Substring(5)) -ForegroundColor Cyan }
    elseif ($line -match '^(STOPPED|Traceback)') { Write-Host $line -ForegroundColor Red }
    elseif ($line -match '^CHECK: ') { Write-Host ('  Check: ' + $line.Substring(7)) -ForegroundColor Yellow }
    elseif ($line -match '^Done:') { Write-Host $line -ForegroundColor Green }
    elseif ($line -match '^(NEED_RAWPY|NEED_FFMPEG|RAWPY_OK|FFMPEG_OK|FFMPEG_MISSING|OUTPUT: |NOT_MARKED: )') { }
    else { Write-Host $line }
  }
  if ($enc) { try { [Console]::OutputEncoding = $enc } catch {} }
  $ErrorActionPreference = $old
  Remove-Item -LiteralPath $argsFile -Force -ErrorAction SilentlyContinue
  $outDirs = @($lines | Where-Object { $_ -match '^OUTPUT: ' } | ForEach-Object { $_.Substring(8).Trim() })
  return [pscustomobject]@{
    Done       = (@($lines | Where-Object { $_ -match '^Done:' }).Count -gt 0)
    NeedRawpy  = (@($lines | Where-Object { $_ -eq 'NEED_RAWPY' }).Count -gt 0)
    NeedFfmpeg = (@($lines | Where-Object { $_ -eq 'NEED_FFMPEG' }).Count -gt 0)
    OutDir     = $(if ($outDirs.Count) { $outDirs[-1] } else { $null })
    OutDirs    = $outDirs
    Lines      = $lines
  }
}

function Ensure-Rawpy([string]$py) {
  # rawpy reads the DNGs. It isn't part of QGIS, so the first run asks before downloading it into 99_Tools\ParcelOverlay\pylib.
  $r = Invoke-Engine $py @('checkraw') -Quiet
  if (@($r.Lines | Where-Object { $_ -match '^RAWPY_OK' }).Count -gt 0) { return $true }
  $msg = "Reading DNG photos needs rawpy (LibRaw), a free photo-decoding library that QGIS doesn't include.`r`n`r`n" +
         "Download it now (about 1 MB from the Python Package Index) into:`r`n$PyLib`r`n`r`n" +
         "Only that folder changes. QGIS itself isn't touched."
  $owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false }
  $ans = [System.Windows.Forms.MessageBox]::Show($owner, $msg, $AppName, [System.Windows.Forms.MessageBoxButtons]::YesNo, [System.Windows.Forms.MessageBoxIcon]::Question)
  $owner.Dispose()
  if ($ans -ne [System.Windows.Forms.DialogResult]::Yes) { return $false }
  if (-not (Test-Path -LiteralPath $PyLib)) { New-Item -ItemType Directory -Path $PyLib -Force | Out-Null }
  Write-Host 'Downloading rawpy...' -ForegroundColor Cyan
  $old = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & $py -m pip install --disable-pip-version-check --no-deps --only-binary=:all: --upgrade --target $PyLib rawpy 2>&1 | ForEach-Object { Write-Host ('  ' + "$_") -ForegroundColor DarkGray }
  $ErrorActionPreference = $old
  $r = Invoke-Engine $py @('checkraw') -Quiet
  $ok = @($r.Lines | Where-Object { $_ -match '^RAWPY_OK' }).Count -gt 0
  if ($ok) { Write-Host ('  ' + (@($r.Lines | Where-Object { $_ -match '^RAWPY_OK' })[0])) -ForegroundColor Green }
  else { Write-Host ($r.Lines -join "`r`n") -ForegroundColor Red }
  return $ok
}

function Ensure-Ffmpeg([string]$py) {
  # ffmpeg reads and writes the videos. It isn't part of QGIS, so the first video run asks before downloading it into 99_Tools\ParcelOverlay\pylib.
  $r = Invoke-Engine $py @('checkraw') -Quiet
  if (@($r.Lines | Where-Object { $_ -match '^FFMPEG_OK' }).Count -gt 0) { return $true }
  $msg = "Marking videos needs ffmpeg, a free video tool that QGIS doesn't include.`r`n`r`n" +
         "Download it now (about 39 MB, the imageio-ffmpeg package from the Python Package Index) into:`r`n$PyLib`r`n`r`n" +
         "Only that folder changes. QGIS itself isn't touched. Choose No to do the photos only."
  $owner = New-Object System.Windows.Forms.Form -Property @{ TopMost = $true; ShowInTaskbar = $false }
  $ans = [System.Windows.Forms.MessageBox]::Show($owner, $msg, $AppName, [System.Windows.Forms.MessageBoxButtons]::YesNo, [System.Windows.Forms.MessageBoxIcon]::Question)
  $owner.Dispose()
  if ($ans -ne [System.Windows.Forms.DialogResult]::Yes) { return $false }
  if (-not (Test-Path -LiteralPath $PyLib)) { New-Item -ItemType Directory -Path $PyLib -Force | Out-Null }
  Write-Host 'Downloading ffmpeg (about 39 MB)...' -ForegroundColor Cyan
  $old = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & $py -m pip install --disable-pip-version-check --no-deps --only-binary=:all: --upgrade --target $PyLib imageio-ffmpeg 2>&1 | ForEach-Object { Write-Host ('  ' + "$_") -ForegroundColor DarkGray }
  $ErrorActionPreference = $old
  $r = Invoke-Engine $py @('checkraw') -Quiet
  $ok = @($r.Lines | Where-Object { $_ -match '^FFMPEG_OK' }).Count -gt 0
  if ($ok) { Write-Host '  ffmpeg is ready' -ForegroundColor Green }
  else { Write-Host ($r.Lines -join "`r`n") -ForegroundColor Red }
  return $ok
}

function Show-CheckWindow([string]$work) {
  # YOU: look at the line on each photo and drag it into place if needed. Returns $false on Cancel.
  if (-not ('NovakParcelOverlay.CheckForm' -as [type])) {
    Add-Type -TypeDefinition $CheckWindowCs -ReferencedAssemblies System.Windows.Forms, System.Drawing -Language CSharp
  }
  $session = Get-Content -LiteralPath (Join-Path $work 'session.json') -Raw | ConvertFrom-Json
  $offFile = Join-Path $work 'offsets.json'
  $prev = $null
  if (Test-Path -LiteralPath $offFile) { try { $prev = Get-Content -LiteralPath $offFile -Raw | ConvertFrom-Json } catch {} }
  $list = New-Object 'System.Collections.Generic.List[NovakParcelOverlay.Photo]'
  foreach ($ph in $session.photos) {
    $p = New-Object NovakParcelOverlay.Photo
    $p.Name = $ph.name; $p.Preview = $ph.preview; $p.PreviewScale = [double]$ph.preview_scale
    $p.W = [int]$ph.W; $p.H = [int]$ph.H
    $p.Fx = [double]$ph.lens.fx; $p.Fy = [double]$ph.lens.fy; $p.Cx = [double]$ph.lens.cx; $p.Cy = [double]$ph.lens.cy
    $p.K1 = [double]$ph.lens.k1; $p.K2 = [double]$ph.lens.k2; $p.K3 = [double]$ph.lens.k3; $p.P1 = [double]$ph.lens.p1; $p.P2 = [double]$ph.lens.p2
    $p.RLim = [double]$ph.rlim; $p.Method = $ph.method; $p.RingsFile = $ph.rings
    $p.IsVideo = ($ph.kind -eq 'video')
    $w = $ph.lens.warp
    if ($w) {
      $p.Warp = $true
      $p.Kr0 = [double]$w.plane[0]; $p.Kr1 = [double]$w.plane[1]; $p.Kr2 = [double]$w.plane[2]; $p.Kr3 = [double]$w.plane[3]
      $p.Kt0 = [double]$w.plane[4]; $p.Kt1 = [double]$w.plane[5]
      $p.WCx = [double]$w.cx; $p.WCy = [double]$w.cy; $p.W3 = [double]$w.W3; $p.H3 = [double]$w.H3; $p.Ox = [double]$w.ox; $p.Oy = [double]$w.oy
    }
    if ($prev -and $prev.($ph.name)) {
      $o = $prev.($ph.name)
      $p.Pan = [double]$o.pan; $p.Tilt = [double]$o.tilt; $p.Roll = [double]$o.roll; $p.Skip = [bool]$o.skip
      if ($o.scale) { $p.Scale = [double]$o.scale }
    }
    $p.Load()
    $list.Add($p)
  }
  $icon = $null
  if (Test-Path -LiteralPath $IconPath) { try { $icon = New-Object System.Drawing.Icon($IconPath) } catch {} }
  $col = [System.Drawing.ColorTranslator]::FromHtml('#' + $Color.TrimStart('#'))
  $form = [NovakParcelOverlay.CheckForm]::new($list, $AppName, $icon, $col)
  [void]$form.ShowDialog()
  $accepted = $form.Accepted
  $form.Dispose()
  if (-not $accepted) { return $false }
  $o = [ordered]@{}
  foreach ($p in $list) { $o[$p.Name] = [ordered]@{ pan = [math]::Round($p.Pan, 4); tilt = [math]::Round($p.Tilt, 4); roll = [math]::Round($p.Roll, 4); scale = [math]::Round($p.Scale, 5); skip = $p.Skip } }
  [IO.File]::WriteAllText($offFile, ($o | ConvertTo-Json -Depth 4), (New-Object System.Text.UTF8Encoding($false)))
  return $true
}

# ---------------------------------------------------------------- main
function Invoke-Main {
  if (-not (Test-EngineCurrent)) { Install-Engine }
  $py = Find-QgisPython

  # What was dropped on the icon (or given): a boundary file, a photos folder, a photo, or a job folder.
  $bnd = $Boundary
  $pho = $Photos
  $vid = $Videos
  $jobPath = $null
  foreach ($p in @($Paths | Where-Object { $_ })) {
    if (-not (Test-Path -LiteralPath $p)) { throw "Can't find $p" }
    $ext = [IO.Path]::GetExtension($p).ToLower()
    if ((Test-Path -LiteralPath $p -PathType Leaf) -and ($VectorExt -contains $ext)) { $bnd = $p }
    elseif ((Test-Path -LiteralPath $p -PathType Leaf) -and ($PhotoExt -contains $ext)) { $pho = Split-Path $p -Parent }
    elseif ((Test-Path -LiteralPath $p -PathType Leaf) -and ($VideoExt -contains $ext)) { if ($pho) { $vid = Split-Path $p -Parent } else { $pho = Split-Path $p -Parent } }
    elseif ((Test-Path -LiteralPath $p -PathType Container) -and (Test-HasMedia $p)) { if ($pho -and -not (Test-HasPhotos $p)) { $vid = $p } else { $pho = $p } }
    else { $jobPath = $p }
  }

  # YOU: which folder of pictures (asked unless a folder was dropped on the icon or given)
  $asked = $false
  if (-not $pho -and -not $vid) {
    Write-Host 'Pick the folder of pictures in the window that just opened.' -ForegroundColor Yellow
    $pho = Ask-PhotosFolder
    if (-not $pho) { Write-Host 'No folder picked, so nothing was drawn.'; return $false }
    $asked = $true
  }

  $jd = $null
  if ($Job) {
    $jd = Find-JobByNumber $Job
    if (-not $jd) { throw "No job $Job in $Active." }
  } elseif ($jobPath) {
    $jd = Resolve-JobDir $jobPath
    if (-not $jd) { $jd = Get-Item -LiteralPath $jobPath }
  } elseif ($pho) {
    $jd = Resolve-JobDir $pho
  } elseif ($bnd) {
    $jd = Resolve-JobDir $bnd
  }
  if ($jd -and -not $pho) { $pho = Find-AerialsFolder $jd.FullName }
  if ($jd -and -not $vid -and -not $NoVideos -and -not $asked) { $vid = Find-VideoFolder $jd.FullName }
  if (-not (Test-HasMedia $pho) -and (Test-HasVideos $vid)) { $pho = $vid; $vid = $null }

  # YOU: the boundary and photos (picked for you when the job has exactly one boundary-looking file and an Aerials folder)
  if (-not $bnd -or -not (Test-HasMedia $pho)) {
    $cands = @()
    if ($jd -and -not $bnd) { $cands = @(Get-BoundaryFiles $jd.FullName) }
    if (-not $bnd -and $cands.Count -eq 1) { $bnd = $cands[0].File.FullName }
    if (-not $bnd -or -not (Test-HasMedia $pho)) {
      Write-Host 'Pick the job and the boundary in the window that just opened.' -ForegroundColor Yellow
      $pre = if ($jd) { $jd.FullName } else { $null }
      $pk = if ($asked) { Pick-JobAndBoundary $pre $pho $vid } else { Pick-JobAndBoundary $pre }
      if (-not $pk) { Write-Host 'Nothing picked, so nothing was drawn.'; return $false }
      $bnd = $pk.Boundary
      $pho = $pk.Photos
      $vid = $pk.Videos
      if ($pk.Job) { $jd = Get-Item -LiteralPath $pk.Job }
    }
  }

  Write-Host ''
  Write-Host ('  Job       {0}' -f $(if ($jd) { $jd.Name } else { '(none)' }))
  Write-Host ('  Boundary  {0}' -f $bnd)
  if ($vid -and [string]::Equals($vid.TrimEnd('\'), $pho.TrimEnd('\'), [StringComparison]::OrdinalIgnoreCase)) { $vid = $null }
  $nPhotos = Count-Files $pho $PhotoExt
  $nVideos = 0
  if (-not $NoVideos) { $nVideos = (Count-Files $pho $VideoExt) + (Count-Files $vid $VideoExt) }
  Write-Host ('  Photos    {0}  ({1} photos{2})' -f $pho, $nPhotos, $(if ($NoVideos) { '' } else { ', {0} videos' -f (Count-Files $pho $VideoExt) }))
  if ($vid -and -not $NoVideos) { Write-Host ('  Videos    {0}  ({1} videos)' -f $vid, (Count-Files $vid $VideoExt)) }
  Write-Host ''

  $needRaw = @(Get-ChildItem -LiteralPath $pho -File | Where-Object { $_.Extension -ieq '.dng' }).Count -gt 0
  if ($needRaw -and -not (Ensure-Rawpy $py)) { throw 'DNGs need rawpy, which was not installed, so nothing was drawn.' }
  $skipVideos = [bool]$NoVideos
  if ($nVideos -gt 0 -and -not $skipVideos -and -not (Ensure-Ffmpeg $py)) {
    if ($nPhotos -eq 0) { throw 'Videos need ffmpeg, which was not installed, so nothing was drawn.' }
    Write-Host 'ffmpeg was not installed, so only the photos will be marked.' -ForegroundColor Yellow
    $skipVideos = $true
  }

  $key = if ($jd) { $jd.Name } else { Split-Path (Split-Path $pho -Parent) -Leaf }
  $work = Join-Path $WorkRoot ($key -replace '[\\/:*?"<>|]', '_')
  if (-not (Test-Path -LiteralPath $work)) { New-Item -ItemType Directory -Path $work -Force | Out-Null }

  $argv = @('prepare', '--photos', $pho, '--boundary', $bnd, '--work', $work)
  if ($jd) { $argv += @('--job', $jd.FullName) }
  if ($EachParcel) { $argv += '--each-parcel' }
  if ($NoLidar) { $argv += '--no-3dep' }
  if ($skipVideos) { $argv += '--no-videos' } elseif ($vid) { $argv += @('--videos', $vid) }
  Write-Host 'Placing the boundary on the photos and videos...' -ForegroundColor Cyan
  $r = Invoke-Engine $py $argv
  $prepLines = $r.Lines
  if (-not $r.Done) {
    $log = Join-Path $env:TEMP 'Parcel Overlay - last run.txt'
    try { [IO.File]::WriteAllLines($log, $r.Lines, (New-Object System.Text.UTF8Encoding($false))) } catch {}
    throw ("It stopped before drawing. Details: {0}" -f $log)
  }

  if (-not $NoCheck) {
    Write-Host ''
    Write-Host 'Check the line on each photo and video in the window that just opened.' -ForegroundColor Yellow
    if (-not (Show-CheckWindow $work)) { Write-Host 'Cancelled, so no copies were made.'; return $false }
  }

  $out = Join-Path $pho $OutName
  $argv = @('render', '--work', $work, '--out', $out, '--color', $Color)
  if ($Width -gt 0) { $argv += @('--width', "$Width") }
  Write-Host ''
  Write-Host 'Drawing the boundary on the full-size photos (about half a minute each) and every frame of each video (longer: progress shows below)...' -ForegroundColor Cyan
  $r = Invoke-Engine $py $argv
  if (-not $r.Done) {
    $log = Join-Path $env:TEMP 'Parcel Overlay - last run.txt'
    try { [IO.File]::WriteAllLines($log, $r.Lines, (New-Object System.Text.UTF8Encoding($false))) } catch {}
    throw ("Drawing stopped. Details: {0}" -f $log)
  }
  $allLines = @($prepLines) + @('') + @($r.Lines)
  try { [IO.File]::WriteAllLines((Join-Path $work 'run_log.txt'), [string[]]$allLines, (New-Object System.Text.UTF8Encoding($false))) } catch {}
  Write-Host ''
  $nm = @($r.Lines | Where-Object { $_ -match '^NOT_MARKED: ' } | ForEach-Object { $_.Substring(12) })
  if ($nm.Count -gt 0) {
    $script:NotMarked = $nm.Count
    Write-Host ('Not marked ({0}), also listed in Parcel Overlay Summary.txt:' -f $nm.Count) -ForegroundColor Yellow
    foreach ($x in $nm) { Write-Host ('  ' + $x) -ForegroundColor Yellow }
    Write-Host ''
  }
  $dirs = @($r.OutDirs | Where-Object { $_ })
  if ($dirs.Count -eq 0) { $dirs = @($out) }
  foreach ($d in $dirs) { Write-Host ("Marked copies: {0}" -f $d) -ForegroundColor Green }
  Write-Host 'The originals were not changed.' -ForegroundColor Green
  if (-not $NoOpen) { foreach ($d in $dirs) { if (Test-Path -LiteralPath $d) { Start-Process -FilePath 'explorer.exe' -ArgumentList ('"{0}"' -f $d) } } }
  return $true
}

# ---------------------------------------------------------------- start
Write-Host ''
Write-Host ("{0} {1}" -f $AppName, $Version) -ForegroundColor Cyan
Write-Host 'Novak Geospatial Solutions™'
Write-Host 'You pick the pictures folder and check the line. Everything else runs itself.' -ForegroundColor DarkGray
Write-Host ''
$ok = $true
$made = $false
$script:NotMarked = 0
try {
  $firstRun = -not [string]::Equals($PSCommandPath, $Installed, [StringComparison]::OrdinalIgnoreCase)
  if ($Install -or $firstRun -or -not (Test-Path -LiteralPath (Get-ShortcutPath)) -or -not (Test-Path -LiteralPath $IconPath) -or -not (Test-EngineCurrent)) { Install-Self }
  if (-not $Install) { $made = Invoke-Main }
} catch {
  $ok = $false
  Write-Host ''
  Write-Host ('Stopped: {0}' -f $_.Exception.Message) -ForegroundColor Red
}
Write-Host ''
if ($ok -and $made -eq $true -and $script:NotMarked -gt 0) {
  [void](Read-Host 'Done. Press Enter to close')
} elseif ($ok -and $made -eq $true) {
  Write-Host 'Done. This window closes in 20 seconds.' -ForegroundColor Green
  Start-Sleep -Seconds 20
} elseif ($Install -and $ok) {
  Write-Host 'Installed. Use the Parcel Overlay shortcut on the desktop.' -ForegroundColor Green
} else {
  [void](Read-Host 'Press Enter to close')
}
