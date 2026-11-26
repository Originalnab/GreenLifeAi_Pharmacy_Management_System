$src = "c:\Users\Grandeville\Desktop\GreenLifeAi_Pharmacy_Management_System"
$zip = "c:\Users\Grandeville\Desktop\GreenLife_TeamViewer_Update_v2026_FINAL.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }

Write-Host "Collecting files from $src..."
$files = Get-ChildItem -Path $src -Recurse -File | Where-Object {
    $_.FullName -notmatch '\\node_modules\\' -and
    $_.FullName -notmatch '\\__pycache__\\' -and
    $_.FullName -notmatch '\\\.git\\' -and
    $_.FullName -notmatch '\\venv\\' -and
    $_.FullName -notmatch '\\\.venv\\' -and
    $_.FullName -notmatch 'GreenLife_TeamViewer_Update_v2026.*\.zip$' -and
    $_.Extension -ne '.pyc'
}

Write-Host "Compressing $($files.Count) files into $zip..."
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zipStream = [System.IO.Compression.ZipFile]::Open($zip, 'Create')
foreach ($file in $files) {
    $relPath = $file.FullName.Substring($src.Length + 1)
    $entry = $zipStream.CreateEntry($relPath, [System.IO.Compression.CompressionLevel]::Optimal)
    $entryStream = $entry.Open()
    $fileStream = [System.IO.File]::OpenRead($file.FullName)
    $fileStream.CopyTo($entryStream)
    $fileStream.Close()
    $entryStream.Close()
}
$zipStream.Dispose()

$sizeMB = [math]::Round((Get-Item $zip).Length / 1MB, 2)
Write-Host "Done: $zip ($sizeMB MB) - $($files.Count) files"
