#!/usr/bin/env bash
set -e

# Deploy the current commit to the Hugging Face Space.
# The medicine CSV is already tracked with Git LFS in this repository, so the
# one-time `git lfs migrate import` step is intentionally NOT run here again
# (re-running it rewrites history on every deploy).

SPACE_REMOTE="${SPACE_REMOTE:-space}"
SPACE_BRANCH="${SPACE_BRANCH:-main}"

echo "==> Step 1: Committing changes..."
git add -A
git commit -m "${COMMIT_MSG:-Deploy to Hugging Face Space}" || true

echo "==> Step 2: Pushing to Hugging Face Space (${SPACE_REMOTE} ${SPACE_BRANCH})..."
git push "$SPACE_REMOTE" "$SPACE_BRANCH"

echo ""
echo "🎉 Successfully pushed to Hugging Face!"
echo "👉 Check your Space build logs at: https://huggingface.co/spaces/arvind112/vision_ai"
