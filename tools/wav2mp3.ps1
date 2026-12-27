# Turns a WAV file into an MP3 with the encoder that ships with Windows. Usage: powershell -File wav2mp3.ps1 in.wav out.mp3 bitrate
param([string]$In, [string]$Out, [int]$Rate = 80000)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Transcoding.MediaTranscoder, Windows.Media.Transcoding, ContentType = WindowsRuntime]
$null = [Windows.Media.MediaProperties.MediaEncodingProfile, Windows.Media.MediaProperties, ContentType = WindowsRuntime]
$m = [System.WindowsRuntimeSystemExtensions].GetMethods()
$op = ($m | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$ap = ($m | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncActionWithProgress`1' })[0]
function Wait-Op($o, $t) { $k = $op.MakeGenericMethod($t).Invoke($null, @($o)); $k.Wait(); $k.Result }
$src = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync((Resolve-Path $In).Path)) ([Windows.Storage.StorageFile])
$full = [IO.Path]::GetFullPath($Out); $dir = Wait-Op ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync([IO.Path]::GetDirectoryName($full))) ([Windows.Storage.StorageFolder])
$dst = Wait-Op ($dir.CreateFileAsync([IO.Path]::GetFileName($full), [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
$p = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateMp3([Windows.Media.MediaProperties.AudioEncodingQuality]::Medium)
$p.Audio = [Windows.Media.MediaProperties.AudioEncodingProperties]::CreateMp3(44100, 1, $Rate)
$r = Wait-Op ((New-Object Windows.Media.Transcoding.MediaTranscoder).PrepareFileTranscodeAsync($src, $dst, $p)) ([Windows.Media.Transcoding.PrepareTranscodeResult])
if (-not $r.CanTranscode) { throw "cannot transcode: $($r.FailureReason)" }
$t = $ap.MakeGenericMethod([double]).Invoke($null, @($r.TranscodeAsync())); $t.Wait(); (Get-Item $full).Length
