#!/bin/sh
set -e
cd "$(dirname "$0")"
OUT=../../viewer3d/v1
mkdir -p $OUT/draco
node_modules/.bin/esbuild src/viewer.js --bundle --format=esm --minify --target=es2022 --legal-comments=none --outfile=$OUT/viewer.js
cp src/viewer.css $OUT/viewer.css
cp node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.js node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.wasm node_modules/three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js $OUT/draco/
[ -f $OUT/logo.png ] || echo "Put the light-background logo at $OUT/logo.png (96 px tall)"
ls -la $OUT $OUT/draco
