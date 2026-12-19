# Logs every remote TCP endpoint owned by processes launched from ExeDir
# (the probe's Electron). Throwaway; short-lived connections under the poll
# interval can be missed.
param([string]$OutFile, [string]$ExeDir, [int]$IntervalMs = 400)

"time_ms,pid,proc,remote_address,remote_port,state" | Out-File -FilePath $OutFile -Encoding utf8
$local = @('0.0.0.0', '::', '127.0.0.1', '::1')
$pids = @()
$lastScan = 0
while ($true) {
  $now = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
  if ($now - $lastScan -gt 3000) {
    $pids = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($ExeDir) } | ForEach-Object { $_.Id })
    $lastScan = $now
  }
  $lines = foreach ($id in $pids) {
    Get-NetTCPConnection -OwningProcess $id -ErrorAction SilentlyContinue |
      Where-Object { $local -notcontains $_.RemoteAddress } |
      ForEach-Object { "$now,$id,electron,$($_.RemoteAddress),$($_.RemotePort),$($_.State)" }
  }
  if ($lines) { $lines | Out-File -FilePath $OutFile -Append -Encoding utf8 }
  Start-Sleep -Milliseconds $IntervalMs
}
