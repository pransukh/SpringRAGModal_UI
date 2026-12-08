Write-Host "==========================" -ForegroundColor Cyan
Write-Host " Cleaning Angular Cache" -ForegroundColor Cyan
Write-Host "==========================" -ForegroundColor Cyan

# Remove Angular build cache
if (Test-Path ".angular") {
    Write-Host "Removing .angular..."
    Remove-Item ".angular" -Recurse -Force
}

# Remove build output
if (Test-Path "dist") {
    Write-Host "Removing dist..."
    Remove-Item "dist" -Recurse -Force
}

# Clean Angular CLI cache
Write-Host "Cleaning Angular CLI cache..."
npx ng cache clean

Write-Host ""
Write-Host "Done!" -ForegroundColor Green