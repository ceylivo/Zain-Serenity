[CmdletBinding(SupportsShouldProcess=$true, ConfirmImpact="High")]
param([string[]]$Remote = @(), [switch]$Execute)
$ErrorActionPreference = "Stop"
$root = git rev-parse --show-toplevel 2>$null
if ($LASTEXITCODE -ne 0 -or -not $root) { throw "Run this script inside a Zain Serenity Git working tree." }
if (-not $Remote -or $Remote.Count -eq 0) { $Remote = @(git remote) }
if (-not $Remote -or $Remote.Count -eq 0) { throw "No Git remotes are configured." }
$targets = @()
foreach ($name in $Remote) {
  $known = @(git remote)
  if ($known -notcontains $name) { Write-Warning "Skipping unknown remote '$name'."; continue }
  $refs = @(git ls-remote --heads $name)
  if ($LASTEXITCODE -ne 0) { throw "Could not list branches for remote '$name'." }
  foreach ($line in $refs) {
    if (-not $line) { continue }
    $parts = $line -split "\s+", 2
    if ($parts.Count -lt 2) { continue }
    $ref = $parts[1]
    if (-not $ref.StartsWith("refs/heads/")) { continue }
    $branchName = $ref.Substring("refs/heads/".Length)
    if ($branchName -eq "main") { continue }
    $targets += [pscustomobject]@{ Remote = $name; Branch = $branchName }
  }
}
if ($targets.Count -eq 0) { Write-Host "All selected remotes already contain only main." -ForegroundColor Green; exit 0 }
Write-Host "Branches that will be deleted (main is protected):" -ForegroundColor Yellow
$targets | Sort-Object Remote, Branch | Format-Table -AutoSize
if (-not $Execute) { Write-Host "Dry run only. Re-run with -Execute to delete these remote branches." -ForegroundColor Cyan; exit 0 }
foreach ($target in $targets) {
  Write-Host "Deleting $($target.Remote)/$($target.Branch) ..."
  git push $target.Remote --delete $target.Branch
  if ($LASTEXITCODE -ne 0) { throw "Deletion failed for $($target.Remote)/$($target.Branch). Stop and inspect branch protection or permissions." }
}
git fetch --all --prune
if ($LASTEXITCODE -ne 0) { throw "Fetch/prune failed after deletion." }
$remaining = @()
foreach ($name in $Remote) {
  $refs = @(git ls-remote --heads $name)
  if ($LASTEXITCODE -ne 0) { throw "Could not verify remote '$name'." }
  foreach ($line in $refs) {
    if ($line -match "refs/heads/(.+)$" -and $Matches[1] -ne "main") { $remaining += "$name/$($Matches[1])" }
  }
}
if ($remaining.Count -gt 0) { Write-Warning "Some non-main branches remain:"; $remaining | ForEach-Object { Write-Warning $_ }; exit 1 }
Write-Host "Verified: only main remains on the selected remotes." -ForegroundColor Green
