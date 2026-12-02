param([string]$Cmd = "")

# Membaca info lagu dari Windows (Spotify, YouTube Music di browser, dll)
# lewat System Media Transport Controls. Mengeluarkan satu baris JSON per 0,7 detik.

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

function Out-Json($obj) {
  $json = $obj | ConvertTo-Json -Compress
  [Console]::Out.WriteLine($json)
  [Console]::Out.Flush()
}

try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
  $null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]

  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  })[0]

  function Await($op, $type) {
    $task = $asTaskGeneric.MakeGenericMethod($type).Invoke($null, @($op))
    $null = $task.Wait(-1)
    $task.Result
  }

  $mgrType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]
  $mgr = Await ($mgrType::RequestAsync()) $mgrType
} catch {
  Out-Json @{ status = "error"; message = "$($_.Exception.Message)" }
  exit 1
}

# Mode perintah: dipanggil sekali untuk play/pause, next, prev
if ($Cmd -ne "") {
  try {
    $s = $mgr.GetCurrentSession()
    if ($null -ne $s) {
      switch ($Cmd) {
        'toggle' { $null = Await ($s.TryTogglePlayPauseAsync()) ([bool]) }
        'next'   { $null = Await ($s.TrySkipNextAsync()) ([bool]) }
        'prev'   { $null = Await ($s.TrySkipPreviousAsync()) ([bool]) }
      }
    }
  } catch { }
  exit 0
}

$lastKey = ""
$thumbFile = ""
$counter = 0
$propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties]

while ($true) {
  try {
    $s = $mgr.GetCurrentSession()
    if ($null -eq $s) {
      Out-Json @{ status = "none" }
    } else {
      $props = Await ($s.TryGetMediaPropertiesAsync()) $propsType
      $info = $s.GetPlaybackInfo()
      $tl = $s.GetTimelineProperties()

      $status = switch ([int]$info.PlaybackStatus) { 4 { 'playing' } 5 { 'paused' } default { 'stopped' } }

      $key = "$($props.Title)|$($props.Artist)"
      if ($key -ne $lastKey) {
        $lastKey = $key
        $thumbFile = ""
        try {
          if ($null -ne $props.Thumbnail) {
            $stream = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
            $reader = New-Object Windows.Storage.Streams.DataReader($stream)
            $null = Await ($reader.LoadAsync([uint32]$stream.Size)) ([uint32])
            $bytes = New-Object byte[] $stream.Size
            $reader.ReadBytes($bytes)
            $counter++
            $thumbFile = Join-Path $env:TEMP "lunar_island_cover_$counter.img"
            [IO.File]::WriteAllBytes($thumbFile, $bytes)
            $reader.Dispose()
            $stream.Dispose()
          }
        } catch { $thumbFile = "" }
      }

      $dur = 0
      try { $dur = ($tl.EndTime - $tl.StartTime).TotalSeconds } catch { }

      Out-Json @{
        status = $status
        title  = "$($props.Title)"
        artist = "$($props.Artist)"
        album  = "$($props.AlbumTitle)"
        pos    = [math]::Round($tl.Position.TotalSeconds, 2)
        dur    = [math]::Round($dur, 2)
        thumb  = $thumbFile
        app    = "$($s.SourceAppUserModelId)"
      }
    }
  } catch {
    Out-Json @{ status = "none" }
  }
  Start-Sleep -Milliseconds 700
}
