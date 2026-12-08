#!/bin/bash
set -euo pipefail

DEST_DIR="${1:-$HOME/Desktop/QZCore_PhoThong}"
ARCHIVE_URL="https://github.com/qzcore/QZCorePT/releases/latest/download/QZCore_PhoThong-macos-portable.tar.gz"
TMP_DIR="$(mktemp -d)"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

echo ">>> Đang tải QZCore Phổ Thông (macOS Portable - bản mới nhất)..."
curl -fL --progress-bar "$ARCHIVE_URL" -o "$TMP_DIR/qzcore.tar.gz"

echo ">>> Đang giải nén vào: $DEST_DIR"
tar -xzf "$TMP_DIR/qzcore.tar.gz" -C "$TMP_DIR"
mkdir -p "$DEST_DIR"

# Chỉ cập nhật gói .app, scripts, template, doc — giữ nguyên toàn bộ qzcore_k12.db, images/, audio/ của giáo viên
rm -rf "$DEST_DIR/QZCore_PhoThong.app"
cp -R "$TMP_DIR/QZCore_PhoThong/QZCore_PhoThong.app" "$DEST_DIR/QZCore_PhoThong.app"
cp -R "$TMP_DIR/QZCore_PhoThong/scripts" "$DEST_DIR/" 2>/dev/null || true
cp -R "$TMP_DIR/QZCore_PhoThong/template" "$DEST_DIR/" 2>/dev/null || true
cp -R "$TMP_DIR/QZCore_PhoThong/doc" "$DEST_DIR/" 2>/dev/null || true

echo ">>> Đang gỡ cờ cách ly Gatekeeper & ký ad-hoc cục bộ..."
xattr -cr "$DEST_DIR" 2>/dev/null || true
codesign --force --deep --sign - "$DEST_DIR/QZCore_PhoThong.app" 2>/dev/null || true
chmod +x "$DEST_DIR/scripts/start_macos.command" 2>/dev/null || true

echo ">>> Hoàn tất! Đang mở QZCore Phổ Thông..."
open "$DEST_DIR/QZCore_PhoThong.app"
