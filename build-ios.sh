#!/bin/bash
# 收租管理系统 iOS 构建脚本
# 在 macOS 上运行，需先安装 Xcode 和 Node.js

set -e

echo "=== 安装依赖 ==="
npm install

echo "=== 构建前端 ==="
npx vite build

echo "=== 同步 Capacitor ==="
npx cap sync ios

echo "=== 打开 Xcode 项目 ==="
open ios/App/App.xcworkspace 2>/dev/null || open ios/App/App.xcodeproj

echo ""
echo "=== 构建完成 ==="
echo "在 Xcode 中："
echo "  1. 选择 Product → Destination → 你的 iPhone"
echo "  2. 选择 Product → Build (Cmd+B) 编译"
echo "  3. 选择 Product → Archive 打包 IPA"
echo ""
echo "如需要修改签名配置："
echo "  Xcode → App target → Signing & Capabilities → 选择你的 Team"
