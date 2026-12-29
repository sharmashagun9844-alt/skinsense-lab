# SkinSense Lab
Skin lesion classifier that runs in the browser. Educational demo, not a medical tool.

## Add your model
Copy `skin_model.onnx` and `config.json` into this folder, next to `index.html`.

## Run on your computer
    python -m http.server 8000
Then open http://localhost:8000 (double-clicking index.html will not work).

## Publish with GitHub Pages
1. Create a public repository and upload all files in this folder.
2. Settings > Pages > Deploy from a branch > main, root folder.
3. Open the link GitHub shows. On a phone, use "Add to Home screen" to install it.
