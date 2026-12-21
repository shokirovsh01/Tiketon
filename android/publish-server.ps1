param([string]$InitialUrl, [switch]$Once)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot
$qa=Join-Path $root '.tools/qa20'
$state=Join-Path $root '.tools/mobile-publisher'
$repo='https://github.com/shokirovsh01/Tiketon.git'
$branch='codex/mobile-endpoint'
$env:GIT_TERMINAL_PROMPT='0'
$params=[System.Security.Cryptography.CspParameters]::new(24)
$params.KeyContainerName='TicketonEndpointV1'
$params.Flags=[System.Security.Cryptography.CspProviderFlags]::UseNonExportableKey
$rsa=[System.Security.Cryptography.RSACryptoServiceProvider]::new(3072,$params)
$modulus=[Convert]::ToBase64String($rsa.ExportParameters($false).Modulus)
if($modulus -ne ([xml](Get-Content "$PSScriptRoot/res/values/config.xml" -Raw)).resources.string[1].'#text'){throw 'Wrong Windows signing identity'}
New-Item -ItemType Directory -Path $state -Force | Out-Null
Set-Location $state
$lock=[IO.File]::Open("$state/publisher.lock",'OpenOrCreate','ReadWrite','None')
function Invoke-EndpointGit {
    $result=& git @args
    if ($LASTEXITCODE){throw 'Cannot update endpoint branch'}
    return $result
}
function Publish-Endpoint($url){
    if(!(Test-Path .git)){
        Invoke-EndpointGit init -q -b $branch
    }
    $remote=Invoke-EndpointGit ls-remote $repo "refs/heads/$branch"
    if($remote){
        Invoke-EndpointGit fetch --quiet $repo "refs/heads/$branch"
        Invoke-EndpointGit switch -q -C $branch FETCH_HEAD
        if((Get-Content endpoint.txt -First 1) -eq $url){return}
    }
    $stamp=[DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    $payload="$url`n$stamp"
    $sig=$rsa.SignData([Text.Encoding]::UTF8.GetBytes($payload),'SHA256')
    [IO.File]::WriteAllText("$state/endpoint.txt","$payload`n$([Convert]::ToBase64String($sig))`n",[Text.Encoding]::ASCII)
    Invoke-EndpointGit add -- endpoint.txt
    Invoke-EndpointGit -c user.name=Ticketon -c user.email=endpoint@ticketon.invalid commit -q -m 'Update signed Ticketon mobile address' -- endpoint.txt
    Invoke-EndpointGit push $repo "HEAD:refs/heads/$branch"
}
function Test-Ticketon($base){
    try{
        $page=curl.exe --fail --silent --max-time 18 "$base/events/"
        return ($LASTEXITCODE -eq 0 -and ($page -join "") -match '/event-assets/events.js')
    }catch{return $false}
}
function Start-TicketonTunnel {
    $log=Join-Path $qa ('mobile-'+[Guid]::NewGuid().ToString('N')+'.log')
    $script:tunnel=Start-Process -WindowStyle Hidden -FilePath "$qa/cloudflared.exe" -ArgumentList 'tunnel --no-autoupdate --protocol http2 --url http://127.0.0.1:19319' -RedirectStandardError $log -PassThru
    for($i=0;$i -lt 45;$i++){
        Start-Sleep 1
        if($tunnel.HasExited){break}
        $url=[regex]::Match([string](Get-Content $log -Raw),'https://[a-z0-9-]+\.trycloudflare\.com').Value
        if($url){return $url}
    }
    throw 'No Cloudflare address'
}
try {
    if(!$InitialUrl -and (Test-Path endpoint.txt)){$InitialUrl=Get-Content endpoint.txt -First 1}
    if($InitialUrl -and $InitialUrl -notmatch '^https://[a-z0-9-]+\.trycloudflare\.com$'){throw 'Invalid address'}
    $url=$InitialUrl
    $published=''
    $misses=0
    do{
        try{
            if($url -and (Test-Ticketon $url)){
                $misses=0
                if($published -ne $url){
                    Publish-Endpoint $url
                    $published=$url
                    Write-Output "Online $url"
                }
            }elseif($Once){throw 'Public site unavailable'}
            elseif(Test-Ticketon 'http://127.0.0.1:19319'){
                $misses++
                if(!$url -or $misses -ge 6){
                    if($tunnel -and !$tunnel.HasExited){$tunnel.Kill()}
                    $url=Start-TicketonTunnel
                    $misses=0
                }
            }
        }catch{
            if($Once){throw}
            Write-Warning $_.Exception.Message
        }
        if(!$Once){Start-Sleep -Seconds 40}
    }while(!$Once)
}finally{$lock.Dispose();$rsa.Dispose()}
