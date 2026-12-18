#!/bin/bash
set -euo pipefail

DEST_DIR="${1:-$HOME/Desktop/QZCoreUni}"
ARCHIVE_URL="https://github.com/qzcore/QZCoreUni/releases/latest/download/QZCoreUni-macos-portable.tar.gz"
TMP_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

echo ">>> Đang tải QZCore Đại học (macOS Portable - bản mới nhất)..."
curl -fL --progress-bar "$ARCHIVE_URL" -o "$TMP_DIR/qzcore.tar.gz"

echo ">>> Đang giải nén vào: $DEST_DIR"
tar -xzf "$TMP_DIR/qzcore.tar.gz" -C "$TMP_DIR"
mkdir -p "$DEST_DIR"

# Chỉ cập nhật gói .app, scripts, template, doc — giữ nguyên toàn bộ qzcore_uni.db, images/, audio/ của giảng viên
rm -rf "$DEST_DIR/QZCoreUni.app"
cp -R "$TMP_DIR/QZCoreUni/QZCoreUni.app" "$DEST_DIR/QZCoreUni.app"
cp -R "$TMP_DIR/QZCoreUni/scripts" "$DEST_DIR/" 2>/dev/null || true
cp -R "$TMP_DIR/QZCoreUni/template" "$DEST_DIR/" 2>/dev/null || true
cp -R "$TMP_DIR/QZCoreUni/doc" "$DEST_DIR/" 2>/dev/null || true

echo ">>> Đang gỡ cờ cách ly Gatekeeper & ký ad-hoc cục bộ..."
xattr -cr "$DEST_DIR" 2>/dev/null || true
codesign --force --deep --sign - "$DEST_DIR/QZCoreUni.app" 2>/dev/null || true
chmod +x "$DEST_DIR/scripts/start_macos.command" 2>/dev/null || true

echo ">>> Hoàn tất! Đang mở QZCore Đại học..."
open "$DEST_DIR/QZCoreUni.app"
