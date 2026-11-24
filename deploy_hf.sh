#!/usr/bin/env bash
set -e

echo "==> Step 1: Committing Git LFS and ZeroGPU configuration..."
git add -A
git commit -m "Configure Git LFS and ZeroGPU deployment" || true

echo "==> Step 2: Migrating medicine CSV to Git LFS (offline, no remote fetch)..."
git lfs migrate import --skip-fetch --include="backend/data/medicines/updated_indian_medicine_data.csv" --yes

echo "==> Step 3: Pushing to Hugging Face Space..."
git push -u space main --force

echo ""
echo "🎉 Successfully pushed to Hugging Face!"
echo "👉 Check your Space build logs at: https://huggingface.co/spaces/arvind112/vision_ai"
