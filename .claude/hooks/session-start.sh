#!/bin/bash
set -euo pipefail

# Only run in Claude Code on the web (remote environment)
if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

# Install gh CLI
if ! command -v gh &>/dev/null; then
  apt-get install -y gh 2>/dev/null
fi

# Persist GitHub token for gh CLI and API access
if [ -n "${CLAUDE_ENV_FILE:-}" ]; then
  if [ -n "${GH_TOKEN:-}" ]; then
    echo "export GH_TOKEN='${GH_TOKEN}'" >> "$CLAUDE_ENV_FILE"
  elif [ -n "${GITHUB_TOKEN:-}" ]; then
    echo "export GH_TOKEN='${GITHUB_TOKEN}'" >> "$CLAUDE_ENV_FILE"
    echo "export GITHUB_TOKEN='${GITHUB_TOKEN}'" >> "$CLAUDE_ENV_FILE"
  fi
fi

# Install Node.js dependencies (root)
cd "$CLAUDE_PROJECT_DIR"
npm ci

# Install Node.js dependencies (mobile)
if [ -f "$CLAUDE_PROJECT_DIR/mobile/package.json" ]; then
  cd "$CLAUDE_PROJECT_DIR/mobile"
  npm ci
fi

# Install Python dependencies (backend)
if [ -f "$CLAUDE_PROJECT_DIR/backend/requirements-dev.txt" ]; then
  pip install -r "$CLAUDE_PROJECT_DIR/backend/requirements-dev.txt" --quiet
fi
