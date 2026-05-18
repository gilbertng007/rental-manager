#!/bin/bash
# 收租管理系统 - Android APK 构建脚本
# 需要 Java JDK 17+ 已安装

set -e

echo "=== 收租管理系统 Android APK 构建 ==="

# 检查 Java
if ! command -v java &> /dev/null; then
  echo "错误: 需要 Java JDK 17+ 但未找到"
  echo "请从 https://adoptium.net 下载安装 OpenJDK 17"
  exit 1
fi

JAVA_VER=$(java -version 2>&1 | head -1)
echo "Java: $JAVA_VER"

# 检查 node
if ! command -v node &> /dev/null; then
  echo "错误: 需要 Node.js"
  exit 1
fi

# 安装依赖
if [ ! -d "node_modules" ]; then
  echo "安装 npm 依赖..."
  npm install
fi

# 构建前端
echo "构建前端..."
npx vite build

# 同步到 Android 项目
echo "同步到 Android 项目..."
npx cap sync

# 构建 APK
echo "构建 APK (Debug)..."
cd android
./gradlew assembleDebug

echo ""
echo "=== 构建完成 ==="
echo "APK 文件: android/app/build/outputs/apk/debug/app-debug.apk"
echo ""
echo "如需构建 Release 版本，请使用 Android Studio 或配置签名密钥"
