$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$PROJECT_ROOT = (Resolve-Path "$PSScriptRoot\..").Path
Set-Location $PROJECT_ROOT

# Studio-free Android SDK resolution order:
# 1. Existing ANDROID_HOME / ANDROID_SDK_ROOT
# 2. Portable D:\AndroidToolchain\sdk or E:\AndroidToolchain\sdk
# 3. Auto-bootstrap headless Google Android Command-Line Tools (NO Android Studio needed)
$candidateSdks = @(
    $env:ANDROID_HOME,
    $env:ANDROID_SDK_ROOT,
    "D:\AndroidToolchain\sdk",
    "E:\AndroidToolchain\sdk",
    "$env:LOCALAPPDATA\Android\Sdk"
) | Where-Object { $_ -and (Test-Path $_) }

$SdkDir = $candidateSdks | Select-Object -First 1
$hasSdkManager = $SdkDir -and ((Test-Path "$SdkDir\cmdline-tools\latest\bin\sdkmanager.bat") -or (Test-Path "$SdkDir\cmdline-tools\bin\sdkmanager.bat"))
$hasAnyPlatform = $SdkDir -and (Test-Path "$SdkDir\platforms\android-*")
if (-not $SdkDir -or (-not $hasSdkManager -and -not $hasAnyPlatform)) {
    if (-not $SdkDir) { $SdkDir = "D:\AndroidToolchain\sdk" }
    Write-Host "Installing headless Android Command-Line Tools into $SdkDir (no Android Studio needed)..."
    New-Item -ItemType Directory -Path "$SdkDir\cmdline-tools" -Force | Out-Null
    $zipPath = "$env:TEMP\android-cmdline-tools.zip"
    $cmdlineUrl = "https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip"
    if (-not (Test-Path $zipPath) -or (Get-Item $zipPath).Length -lt 100000000) {
        if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
            & curl.exe -L --fail --retry 3 $cmdlineUrl -o $zipPath
            if ($LASTEXITCODE -ne 0) { throw "Failed to download Android Command-Line Tools" }
        } else {
            Invoke-WebRequest -Uri $cmdlineUrl -OutFile $zipPath -UseBasicParsing
        }
    }
    if (Test-Path "$SdkDir\cmdline-tools\_extract") {
        Remove-Item "$SdkDir\cmdline-tools\_extract" -Recurse -Force
    }
    New-Item -ItemType Directory -Path "$SdkDir\cmdline-tools\_extract" -Force | Out-Null
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::ExtractToDirectory($zipPath, "$SdkDir\cmdline-tools\_extract")
    if (Test-Path "$SdkDir\cmdline-tools\latest") {
        Remove-Item "$SdkDir\cmdline-tools\latest" -Recurse -Force
    }
    Move-Item "$SdkDir\cmdline-tools\_extract\cmdline-tools" "$SdkDir\cmdline-tools\latest"
    Remove-Item "$SdkDir\cmdline-tools\_extract" -Recurse -Force
    Remove-Item $zipPath -Force
}

$env:ANDROID_HOME = $SdkDir
$env:ANDROID_SDK_ROOT = $SdkDir

# Read compileSdkVersion from android/variables.gradle (default 37)
$varsContent = Get-Content "$PROJECT_ROOT\android\variables.gradle" -Raw
$compileSdk = 37
if ($varsContent -match "compileSdkVersion\s*=\s*(\d+)") {
    $compileSdk = [int]$Matches[1]
}

# Ensure required platform & build-tools are installed headless if sdkmanager is available
$sdkManager = @(
    "$SdkDir\cmdline-tools\latest\bin\sdkmanager.bat",
    "$SdkDir\cmdline-tools\bin\sdkmanager.bat"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($sdkManager) {
    $platformPkg = if ($compileSdk -ge 37) { "platforms;android-$compileSdk.0" } else { "platforms;android-$compileSdk" }
    $hasTargetPlatform = Test-Path "$SdkDir\platforms\android-$compileSdk*"
    if (-not $hasTargetPlatform) {
        Write-Host "Installing headless Android SDK platform-tools, $platformPkg, and build-tools;$compileSdk.0.0..."
        $licenseFile = "$env:TEMP\sdk_yes.txt"
        Set-Content -Path $licenseFile -Value (("y`r`n" * 20))
        cmd.exe /c "`"$sdkManager`" `"--sdk_root=$SdkDir`" --licenses < `"$licenseFile`"" | Out-Null
        cmd.exe /c "`"$sdkManager`" `"--sdk_root=$SdkDir`" `"platform-tools`" `"$platformPkg`" `"build-tools;$compileSdk.0.0`""
        Remove-Item $licenseFile -ErrorAction SilentlyContinue
        if ($LASTEXITCODE -ne 0) {
            throw "sdkmanager failed to install Android SDK $compileSdk packages."
        }
    }
}

Write-Host "1. Building Vite production bundle in $PROJECT_ROOT..."
cmd.exe /c "npm run build"
if ($LASTEXITCODE -ne 0) {
    throw "Vite build failed with exit code $LASTEXITCODE"
}

Write-Host "2. Syncing Capacitor Android assets..."
cmd.exe /c "npx cap sync android"
if ($LASTEXITCODE -ne 0) {
    throw "Capacitor sync failed with exit code $LASTEXITCODE"
}

Write-Host "3. Compiling Android APK via headless Gradle CLI..."
# Read exact Gradle version from gradle-wrapper.properties so we never hit gradlew's 10s socket timeout
$wrapperProps = Get-Content "$PROJECT_ROOT\android\gradle\wrapper\gradle-wrapper.properties" -Raw
$gradleVersion = "9.8.2"
if ($wrapperProps -match "gradle-([0-9]+\.[0-9]+(?:\.[0-9]+)?)-(?:bin|all)\.zip") {
    $gradleVersion = $Matches[1]
}
$gradleDistDir = "D:\AndroidToolchain\gradle-$gradleVersion"
$gradleBin = "$gradleDistDir\bin\gradle.bat"
if (-not (Test-Path $gradleBin)) {
    Write-Host "Installing portable Gradle $gradleVersion into $gradleDistDir (headless, no Android Studio)..."
    $gradleZip = "$env:TEMP\gradle-$gradleVersion-bin.zip"
    $gradleUrl = "https://downloads.gradle.org/distributions/gradle-$gradleVersion-bin.zip"
    Remove-Item $gradleZip -Force -ErrorAction SilentlyContinue
    if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
        & curl.exe -L -C - --fail --retry 5 --retry-delay 3 $gradleUrl -o $gradleZip
        if ($LASTEXITCODE -ne 0) { throw "Failed to download Gradle $gradleVersion" }
    } else {
        Invoke-WebRequest -Uri $gradleUrl -OutFile $gradleZip -UseBasicParsing
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::ExtractToDirectory($gradleZip, "D:\AndroidToolchain")
    Remove-Item $gradleZip -Force -ErrorAction SilentlyContinue
}

Set-Location "$PROJECT_ROOT\android"
[Environment]::CurrentDirectory = "$PROJECT_ROOT\android"
& $gradleBin assembleDebug --no-daemon
if ($LASTEXITCODE -ne 0) {
    throw "Gradle assembleDebug failed with exit code $LASTEXITCODE"
}

Write-Host "4. Exporting APK to dist-apk\Garhwal-Lights-IMS.apk..."
Set-Location $PROJECT_ROOT
if (-not (Test-Path "dist-apk")) {
    New-Item -ItemType Directory -Path "dist-apk" | Out-Null
}
Copy-Item "android\app\build\outputs\apk\debug\app-debug.apk" "dist-apk\Garhwal-Lights-IMS.apk" -Force

$apk = Get-Item "dist-apk\Garhwal-Lights-IMS.apk"
$size = $apk.Length / 1MB
Write-Host ("SUCCESS: Built Garhwal-Lights-IMS.apk ({0:N2} MB) at {1}" -f $size, $apk.FullName)
