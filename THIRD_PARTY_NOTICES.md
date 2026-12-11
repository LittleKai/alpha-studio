# Third-Party Notices

This project incorporates algorithms and architectural patterns adapted from the following open-source repositories:

1. **google-gemini/demolab** (`skills/nano-banana-parallax`)
   - License: Apache License 2.0
   - Adapted components:
     - 2D integral-image (`boxSum2d`) RGBA despeckle, alpha floor cleanup, and zero-alpha RGB bleed protection in `scripts/hero-assets/clean_rgba_webp.py`.
     - 5-gate WCAG pixel-contrast verification methodology (`medRatio`, `worstP15`, `worstCellMed`, `lastLineP20`, `bgStd`) in `scripts/hero-contrast-qa.mjs`.

2. **emilrueh/ai-alpha-bg**
   - License: MIT License
   - Adapted components:
     - Difference-matte triangulation formula (`solve_alpha`, residual drift check, un-premultiplied foreground color recovery) in `scripts/hero-assets/triangulation_matte.py`.

3. **paolotosolini/nano-banana-3-layer-explode**
   - License: MIT License
   - Adapted components:
     - Multi-plane 2.5D off-axis perspective lens-shift (`PerspectiveCamera.setViewOffset`, `(D - z) / D` plane sizing, straight-alpha `premultiplyAlpha: 'none'` `ImageBitmapLoader` edge handling) in `src/utils/heroParallaxMath.ts` and `src/components/landing/HeroLayeredParallaxThree.tsx`.
