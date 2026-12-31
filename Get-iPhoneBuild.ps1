# Requires GitHub CLI signed into an account with Actions access to this repository.
[CmdletBinding()]
param(
  [ValidateSet('macos-latest','macos-15-intel','macos-15')]
  [string] $Runner='macos-latest',
  [long] $RunId=0,
  [switch] $Build
)
$ErrorActionPreference='Stop'
$repo='cuchim123123/courses-shelf'
function Invoke-ShelfGitHub {
  $lines = & gh @args
  if ($LASTEXITCODE -ne 0) { throw 'GitHub CLI failed. Check gh auth status and repository access.' }
  return $lines
}
if ($Build -and $RunId) { throw 'Choose either -Build or -RunId.' }
if ($Build) {
  $since = [DateTimeOffset]::UtcNow.AddSeconds(-5)
  $prior = @(Invoke-ShelfGitHub run list -R $repo --workflow iphone.yml --limit 20 --json databaseId --jq '.[].databaseId')
  Invoke-ShelfGitHub workflow run iphone.yml -R $repo --ref main -f "runner=$Runner"
  for ($i=0; $i -lt 25 -and !$RunId; $i++) {
    Start-Sleep -Seconds 4
    $runs = Invoke-ShelfGitHub run list -R $repo --workflow iphone.yml --branch main --event workflow_dispatch --limit 10 --json 'databaseId,createdAt' | ConvertFrom-Json
    foreach($r in $runs) {
      if ($prior -notcontains [string]$r.databaseId -and [DateTimeOffset]$r.createdAt -ge $since) { $RunId=$r.databaseId; break }
    }
  }
} elseif (!$RunId) {
  $RunId = Invoke-ShelfGitHub run list -R $repo --workflow iphone.yml --branch main --status success --limit 1 --json databaseId --jq '.[0].databaseId // empty'
}
if (!$RunId) { throw 'No matching build yet. Check the CourseShelf iPhone workflow on GitHub.' }
Write-Host "https://github.com/$repo/actions/runs/$RunId"
do {
  $run=Invoke-ShelfGitHub run view $RunId -R $repo --json 'status,conclusion,workflowName,headBranch,headSha' | ConvertFrom-Json
  if ($run.workflowName -ne 'CourseShelf iPhone' -or $run.headBranch -ne 'main') {throw 'Expected a CourseShelf iPhone build on main.'}
  Write-Host $run.status $run.conclusion
  if ($run.status -ne 'completed') {Start-Sleep -Seconds 30}
} until ($run.status -eq 'completed')
if ($run.conclusion -ne 'success') {throw 'The build did not pass. Review the workflow log before installing.'}
$out = Join-Path $PSScriptRoot ".local\builds\$RunId"
$ipa = Join-Path $out 'CourseShelf.ipa'
if (!(Test-Path -LiteralPath $ipa)) {
  Invoke-ShelfGitHub run download $RunId -R $repo --name CourseShelf-iPhone --dir $out
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [IO.Compression.ZipFile]::OpenRead($ipa)
try {
  foreach ($item in @('CourseShelf','Info.plist','site/index.html','site/app.js')) {
    $entry = $archive.GetEntry("Payload/CourseShelf.app/$item")
    if (!$entry -or $entry.Length -eq 0) { throw "Invalid archive. Missing $item" }
  }
} finally { $archive.Dispose() }
Write-Host "Built from $($run.headSha)"
Get-FileHash -LiteralPath $ipa -Algorithm SHA256 | Format-List
Write-Host "Open in Sideloadly: $ipa"
