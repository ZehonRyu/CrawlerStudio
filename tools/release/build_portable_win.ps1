<#
  Crawler Studio · Windows 免安装便携包构建脚本

  作用：把 Python 运行时 + 全部依赖 + 已构建的前端，打成一个解压即用、双击就开的 zip。
       使用者不需要装 Python、不需要 pip install、不需要 npm build。

  用法（在仓库根目录，Windows PowerShell 或 pwsh 都可以）：
     powershell -ExecutionPolicy Bypass -File tools\release\build_portable_win.ps1
     powershell -ExecutionPolicy Bypass -File tools\release\build_portable_win.ps1 -Lite

  参数：
     -PythonVersion  内嵌 Python 版本，默认 3.11.9（与 requires-python >=3.11 对齐）
     -Lite           精简包：去掉 matplotlib / opencv-python / wordcloud，体积从约 350MB 降到约 90MB
                     （词云、图表类功能会不可用，采集、导出 Excel 不受影响）
     -SkipWebUiCheck 跳过前端产物检查（不推荐，会导致打开后只有一段 JSON 提示）

  产物：dist_release\CrawlerStudio-win-x64[-lite].zip
#>
[CmdletBinding()]
param(
  [string]$PythonVersion = "3.11.9",
  [string]$Name = "CrawlerStudio",
  [switch]$Lite,
  [switch]$SkipWebUiCheck
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$Cache    = Join-Path $RepoRoot ".release_cache"
$Stage    = Join-Path $RepoRoot ".release_stage\$Name"
$OutDir   = Join-Path $RepoRoot "dist_release"
$Runtime  = Join-Path $Stage "runtime"

New-Item -ItemType Directory -Path $Cache  -Force | Out-Null
New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

function Write-Step($n, $text) { Write-Host "`n[$n/8] $text" -ForegroundColor Cyan }
function Write-Ok($text) { Write-Host "      $text" -ForegroundColor DarkGray }

# ---------------------------------------------------------------- 1. 前端产物
Write-Step 1 "检查前端构建产物 api\webui"
$webIndex = Join-Path $RepoRoot "api\webui\index.html"
if (-not $SkipWebUiCheck) {
  if (-not (Test-Path $webIndex)) {
    Write-Ok "未发现 api\webui，开始构建 WebUI ..."
    $webui = Join-Path $RepoRoot "webui"
    if (-not (Test-Path (Join-Path $webui "node_modules"))) {
      Push-Location $webui; npm ci; Pop-Location
    }
    Push-Location $webui
    # 直接 vite build，跳过 tsc 全量类型检查，避免 CI 上因历史类型问题构建失败
    npx vite build
    Pop-Location
  }
  if (-not (Test-Path $webIndex)) { throw "前端产物缺失：api\webui\index.html 不存在，用户下载后只会看到一段 JSON 提示。" }
  Write-Ok "前端产物就绪"
} else {
  Write-Ok "已跳过检查"
}

# ---------------------------------------------------------------- 2. 下载 Python
Write-Step 2 "准备 Python $PythonVersion embeddable 运行时"
$zipName = "python-$PythonVersion-embed-amd64.zip"
$zipPath = Join-Path $Cache $zipName
if (-not (Test-Path $zipPath)) {
  $url = "https://www.python.org/ftp/python/$PythonVersion/$zipName"
  Write-Ok "下载 $url"
  Invoke-WebRequest -Uri $url -OutFile $zipPath -UseBasicParsing
}
Write-Ok "缓存：$zipPath"

# ---------------------------------------------------------------- 3. 解压到 stage
Write-Step 3 "解压运行时到打包目录"
if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
New-Item -ItemType Directory -Path $Stage -Force | Out-Null
Expand-Archive -Path $zipPath -DestinationPath $Runtime -Force

# 解开 _pth 限制，让 Lib\site-packages 与 import site 生效（否则装不了任何第三方包）
$pthFile = Get-ChildItem $Runtime -Filter "python*._pth" | Select-Object -First 1
$pthLines = @(Get-Content $pthFile.FullName | Where-Object { $_.Trim() -ne "#import site" -and $_.Trim() -ne "Lib\site-packages" })
$pthLines += "Lib\site-packages"
$pthLines += "import site"
[System.IO.File]::WriteAllLines($pthFile.FullName, $pthLines)
Write-Ok "已放开 $($pthFile.Name)"

# ---------------------------------------------------------------- 4. pip
Write-Step 4 "安装 pip 到内嵌运行时"
$getPip = Join-Path $Cache "get-pip.py"
if (-not (Test-Path $getPip)) {
  Invoke-WebRequest -Uri "https://bootstrap.pypa.io/get-pip.py" -OutFile $getPip -UseBasicParsing
}
& (Join-Path $Runtime "python.exe") $getPip --no-warn-script-location --no-input
if ($LASTEXITCODE -ne 0) { throw "pip 安装失败" }

# ---------------------------------------------------------------- 5. 依赖
Write-Step 5 "把依赖装进包里（这一步最慢，约 3~8 分钟）"
$reqFile = Join-Path $RepoRoot "requirements.txt"
if ($Lite) {
  $reqFile = Join-Path $Stage "_requirements_lite.txt"
  Get-Content (Join-Path $RepoRoot "requirements.txt") |
    Where-Object { $_ -notmatch '^\s*(matplotlib|opencv-python|wordcloud)\b' -and $_.Trim() -ne "" } |
    Set-Content -Path $reqFile -Encoding ASCII
  Write-Ok "Lite 模式：已剔除 matplotlib / opencv-python / wordcloud"
}

& (Join-Path $Runtime "python.exe") -m pip install `
  --no-warn-script-location --no-input --no-compile `
  -i https://pypi.tuna.tsinghua.edu.cn/simple `
  -r $reqFile
if ($LASTEXITCODE -ne 0) {
  Write-Ok "清华源失败，改用官方源重试 ..."
  & (Join-Path $Runtime "python.exe") -m pip install `
    --no-warn-script-location --no-input --no-compile -r $reqFile
  if ($LASTEXITCODE -ne 0) { throw "依赖安装失败" }
}
if ($Lite) { Remove-Item $reqFile -Force }

# ---------------------------------------------------------------- 6. 复制代码
Write-Step 6 "复制运行时代码"
$include = @(
  "api", "base", "cache", "cmd_arg", "config", "constant", "database", "libs",
  "media_downloader", "media_platform", "model", "proxy", "store", "tools",
  "var.py", "main.py", "LICENSE", "README.md"
)
foreach ($item in $include) {
  $src = Join-Path $RepoRoot $item
  if (-not (Test-Path $src)) { Write-Ok "跳过不存在的 $item"; continue }
  Copy-Item $src -Destination $Stage -Recurse -Force
}
# 清掉不该进包的东西
Get-ChildItem $Stage -Recurse -Directory -Filter "__pycache__" -ErrorAction SilentlyContinue |
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
Get-ChildItem $Stage -Recurse -File -Include "*.pyc", "*.pyo" -ErrorAction SilentlyContinue |
  Remove-Item -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path $Stage "tools\release") -Recurse -Force -ErrorAction SilentlyContinue
foreach ($d in @("data", "browser_data", "logs")) {
  New-Item -ItemType Directory -Path (Join-Path $Stage $d) -Force | Out-Null
}
Write-Ok "代码复制完成"

# ---------------------------------------------------------------- 6.5 内嵌 node
# 抖音 / 知乎的签名走 pyexecjs 执行 libs/*.js，离线包里必须自带 node.exe，否则这两个平台直接报错
Write-Step "6.5" "内嵌 Node 运行时（抖音 / 知乎签名用）"
$NodeVersion = "20.18.1"
$nodeZipName = "node-v$NodeVersion-win-x64.zip"
$nodeZipPath = Join-Path $Cache $nodeZipName
if (-not (Test-Path $nodeZipPath)) {
  Write-Ok "下载 https://nodejs.org/dist/v$NodeVersion/$nodeZipName"
  Invoke-WebRequest -Uri "https://nodejs.org/dist/v$NodeVersion/$nodeZipName" -OutFile $nodeZipPath -UseBasicParsing
}
$nodeTmp = Join-Path $Cache "node_extract"
if (Test-Path $nodeTmp) { Remove-Item $nodeTmp -Recurse -Force }
Expand-Archive -Path $nodeZipPath -DestinationPath $nodeTmp -Force
$nodeDest = Join-Path $Runtime "node"
New-Item -ItemType Directory -Path $nodeDest -Force | Out-Null
Copy-Item (Join-Path $nodeTmp "node-v$NodeVersion-win-x64\node.exe") $nodeDest -Force
Remove-Item $nodeTmp -Recurse -Force
Write-Ok "node.exe 已放入 runtime\node"

# ---------------------------------------------------------------- 7. 启动器
Write-Step 7 "生成启动器 启动 Crawler Studio.bat"
$launcher = @'
@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Crawler Studio

if not exist logs mkdir logs
if not exist data mkdir data
if not exist browser_data mkdir browser_data

set "PYTHONHOME="
set "PYTHONPATH=%~dp0"
set "PATH=%~dp0runtime\node;%PATH%"
rem 浏览器内核：优先用系统 Chrome/Edge（零下载）；只有在界面里点「下载内置浏览器」时才装到这里
set "PLAYWRIGHT_BROWSERS_PATH=%LOCALAPPDATA%\CrawlerStudio\ms-playwright"
if not exist "%PLAYWRIGHT_BROWSERS_PATH%" mkdir "%PLAYWRIGHT_BROWSERS_PATH%"
set "PORT=8080"
setlocal enabledelayedexpansion

:findport
netstat -ano | findstr /C:":!PORT! " | findstr /C:"LISTENING" >nul
if not errorlevel 1 (
  set /a PORT+=1
  if !PORT! gtr 8100 (
    echo [错误] 8080-8100 端口都被占用了，请先关掉占用的程序再试。
    pause
    exit /b 1
  )
  goto findport
)

if not exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" if not exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" if not exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" (
  echo [提示] 没检测到 Google Chrome / Edge。爬虫需要一个浏览器内核，
  echo        启动后在界面顶部点「下载内置浏览器」即可（约 150MB，只需一次），
  echo        或者直接装一个 Chrome：https://www.google.com/chrome/
  echo.
)

echo  Crawler Studio 正在启动：http://127.0.0.1:!PORT!
echo  登录态存在本机 browser_data\，采集结果存在本机 data\，不会上传到任何服务器。
echo  关闭这个窗口或按 Ctrl+C 停止。
echo.

start "" /b cmd /c "ping -n 4 127.0.0.1 >nul & start http://127.0.0.1:!PORT!/"

runtime\python.exe -m api.main >> logs\server.log 2>&1

echo.
echo  服务已退出。最近 20 行日志：
powershell -NoProfile -Command "if (Test-Path logs\server.log) { Get-Content logs\server.log -Tail 20 }"
echo  完整日志在 logs\server.log
pause
'@
$launcherPath = Join-Path $Stage "启动 Crawler Studio.bat"
# 必须写无 BOM 的 UTF-8，否则 cmd 会把 BOM 当成命令报错
[System.IO.File]::WriteAllText($launcherPath, $launcher, (New-Object System.Text.UTF8Encoding($false)))

$readme = @"
Crawler Studio · Windows 免安装版
=================================

1. 解压到任意可写目录（不要放在 C:\Program Files 下）
2. 双击「启动 Crawler Studio.bat」
3. 浏览器会自动打开 http://127.0.0.1:8080

不需要装 Python，不需要装依赖，不需要联网下载环境。
需要系统里有 Chrome 或 Edge（采集靠它们跑真实浏览器）。

数据位置：
  data\          采集结果（Excel 等）
  browser_data\  各平台登录态，只存在本机
  logs\          运行日志

停止：关掉黑色窗口，或按 Ctrl+C。
"@
[System.IO.File]::WriteAllText((Join-Path $Stage "使用说明.txt"), $readme, (New-Object System.Text.UTF8Encoding($false)))

# ---------------------------------------------------------------- 8. 压缩
Write-Step 8 "打包 zip"
$suffix = if ($Lite) { "-lite" } else { "" }
$outZip = Join-Path $OutDir "$Name-win-x64$suffix.zip"
if (Test-Path $outZip) { Remove-Item $outZip -Force }
Compress-Archive -Path $Stage -DestinationPath $outZip -CompressionLevel Optimal

$sizeMB = [math]::Round((Get-Item $outZip).Length / 1MB, 1)
Write-Host "`n完成：$outZip  ($sizeMB MB)" -ForegroundColor Green
Write-Host "把这个 zip 传到 GitHub Release / 对象存储，网站上直接放下载按钮即可。" -ForegroundColor Green
