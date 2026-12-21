param([string]$Tools,[string]$Platform,[string]$Work)
$ErrorActionPreference='Stop'
$java="$env:JAVA_HOME/bin"
$lib="$Platform/android.jar"
function RunTool($program) {
    & $program @args
    if ($LASTEXITCODE) { throw "$program exited with $LASTEXITCODE" }
}
New-Item -Path "$Work/classes","$Work/gen","$Work/dex" -ItemType Directory -Force | Out-Null
Set-Location $Work
Copy-Item -LiteralPath "$PSScriptRoot/res" -Destination . -Recurse -Force
Copy-Item "$PSScriptRoot/AndroidManifest.xml" .
RunTool "$Tools/aapt2.exe" compile --dir res -o resources.zip
RunTool "$Tools/aapt2.exe" link -I $lib --manifest AndroidManifest.xml --java gen -o ticketon-base.apk resources.zip
RunTool "$java/javac.exe" -encoding UTF-8 -source 8 -target 8 -bootclasspath "$lib;$Tools/core-lambda-stubs.jar" -d classes "$PSScriptRoot/src/MainActivity.java" gen/tj/ticketon/showcase/R.java
RunTool "$java/jar.exe" cf app.jar -C classes .
RunTool "$java/java.exe" -cp "$Tools/lib/d8.jar" com.android.tools.r8.D8 --min-api 26 --lib $lib --output dex app.jar
RunTool "$java/jar.exe" uf ticketon-base.apk -C dex classes.dex
RunTool "$Tools/zipalign.exe" -f 4 ticketon-base.apk aligned.apk
if (!(Test-Path ticketon.p12)){
    $env:TICKETON_SIGN=[guid]::NewGuid().ToString('N')
    $env:TICKETON_SIGN | Set-Content signing.txt -Encoding ascii
    RunTool "$java/keytool.exe" -genkeypair -alias ticketon -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Ticketon Demo" -keystore ticketon.p12 "-storepass:env" TICKETON_SIGN
}
$env:TICKETON_SIGN=Get-Content signing.txt
RunTool "$java/java.exe" -jar "$Tools/lib/apksigner.jar" sign --ks ticketon.p12 --ks-pass env:TICKETON_SIGN --out Ticketon.apk aligned.apk
RunTool "$java/java.exe" -jar "$Tools/lib/apksigner.jar" verify --verbose Ticketon.apk
RunTool "$Tools/zipalign.exe" -c 4 Ticketon.apk
RunTool "$Tools/aapt2.exe" dump badging Ticketon.apk
New-Item -ItemType Directory -Force "$PSScriptRoot/../.tools/release" | Out-Null
Copy-Item Ticketon.apk "$PSScriptRoot/../.tools/release/Ticketon.apk"
