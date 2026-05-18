@echo off
chcp 65001 >nul
echo === 收租管理系统 - Android APK 构建 ===
echo.

:: 检查 Java
java -version 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [错误] 未找到 Java JDK 17+
    echo 请从 https://adoptium.net 下载安装 OpenJDK 17
    echo 安装时勾选 "Set JAVA_HOME variable"
    pause
    exit /b 1
)

echo [1/4] 安装 npm 依赖...
call npm install

echo [2/4] 构建前端...
call npx vite build

echo [3/4] 同步到 Android 项目...
call npx cap sync

echo [4/4] 构建 APK (Debug)...
cd android
call gradlew.bat assembleDebug
cd ..

echo.
echo === 构建完成 ===
echo APK 文件: android\app\build\outputs\apk\debug\app-debug.apk
echo.
echo 将此 APK 复制到安卓手机，打开后允许"未知来源"安装即可。
pause
