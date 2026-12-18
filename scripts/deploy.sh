#!/bin/sh
# Terbitkan folder dist/ ke branch gh-pages, yang ditampilkan GitHub Pages.
# Branch itu hanya berisi hasil build, jadi riwayatnya selalu diganti.
set -e
cd "$(dirname "$0")/.."

remote=$(git remote get-url origin)
name=$(git config user.name)
email=$(git config user.email)
source=$(git rev-parse --short HEAD)

npm test
npm run build

cd dist
rm -rf .git
touch .nojekyll
git init -q -b gh-pages
git add -A
git -c user.name="$name" -c user.email="$email" commit -q -m "Terbitkan $source"
git push -f "$remote" gh-pages
rm -rf .git
