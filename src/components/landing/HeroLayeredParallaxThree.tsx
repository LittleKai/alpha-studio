import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    HERO_PARALLAX_CONFIG,
    computeCoverPlaneSize,
    computeLayerTransform,
    computeOffAxisCamera,
    smoothParallaxStep,
} from '../../utils/heroParallaxMath';

interface HeroLayeredParallaxThreeProps {
    theme: 'light' | 'dark';
    stillAlt: string;
    reduceMotion: boolean;
}

const markHeroReady = (isActive: () => boolean) => {
    const fontsReady = document.fonts?.ready ?? Promise.resolve();
    void fontsReady.finally(() => {
        if (isActive()) {
            document.body.dataset.heroReady = '1';
        }
    });
};

const HeroLayeredParallaxThree: React.FC<HeroLayeredParallaxThreeProps> = ({
    theme,
    stillAlt,
    reduceMotion,
}) => {
    const hostRef = useRef<HTMLDivElement>(null);
    const mountedRef = useRef(true);
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);

    const useSmall = useMemo(
        () => typeof window !== 'undefined' && window.innerWidth < 768,
        [],
    );

    const urls = useMemo(() => {
        const suffix = useSmall ? '-sm' : '';
        const base = `/images/hero-layered/${theme}`;
        return {
            scene: `${base}/z-scene${suffix}.webp`,
            mid: `${base}/z-mid${suffix}.webp`,
            near: `${base}/z-near${suffix}.webp`,
        };
    }, [theme, useSmall]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        if (failed) markHeroReady(() => mountedRef.current);
    }, [failed]);

    useEffect(() => {
        delete document.body.dataset.heroReady;
        setReady(false);
        setFailed(false);

        const host = hostRef.current;
        if (!host) return;

        let disposed = false;
        const cleanups: (() => void)[] = [];
        const cleanup = () => {
            for (const release of cleanups.splice(0).reverse()) release();
        };

        (async () => {
            // Defer 1 microtask so React 19 StrictMode probe unmount cancels cleanly before WebGL init.
            await Promise.resolve();
            if (disposed || !hostRef.current) return;

            try {
                const THREE = await import('three');
                if (disposed || !hostRef.current) return;

                const container = hostRef.current;
                const initW = Math.max(1, container.clientWidth);
                const initH = Math.max(1, container.clientHeight);
                const dpr = Math.min(window.devicePixelRatio || 1, 2);

                const renderer = new THREE.WebGLRenderer({
                    alpha: false,
                    antialias: true,
                    powerPreference: 'high-performance',
                });
                cleanups.push(() => {
                    renderer.setAnimationLoop(null);
                    renderer.dispose();
                    renderer.forceContextLoss();
                    renderer.domElement.remove();
                });

                renderer.setPixelRatio(dpr);
                renderer.outputColorSpace = THREE.SRGBColorSpace;
                renderer.toneMapping = THREE.NoToneMapping;
                const clearCss = getComputedStyle(document.documentElement)
                    .getPropertyValue('--bg-primary')
                    .trim();
                renderer.setClearColor(
                    new THREE.Color(clearCss || (theme === 'light' ? '#eef7fb' : '#07111f')),
                    1,
                );
                renderer.setSize(initW, initH, false);

                const canvas = renderer.domElement;
                canvas.style.display = 'block';
                canvas.style.width = '100%';
                canvas.style.height = '100%';
                canvas.setAttribute('aria-hidden', 'true');
                const onContextLost = () => {
                    if (disposed) return;
                    disposed = true;
                    cleanup();
                    setReady(false);
                    setFailed(true);
                };
                canvas.addEventListener('webglcontextlost', onContextLost);
                cleanups.push(() => canvas.removeEventListener('webglcontextlost', onContextLost));
                container.appendChild(canvas);

                const loader = new THREE.ImageBitmapLoader();
                loader.setOptions({
                    imageOrientation: 'flipY',
                    premultiplyAlpha: 'none',
                });

                const loadedBitmaps: ImageBitmap[] = [];
                cleanups.push(() => {
                    for (const bmp of loadedBitmaps.splice(0)) bmp.close();
                });

                const settledLoads = await Promise.allSettled([
                    loader.loadAsync(urls.scene),
                    loader.loadAsync(urls.mid),
                    loader.loadAsync(urls.near),
                ]);

                let firstLoadError: unknown = null;
                const bitmaps: ImageBitmap[] = [];
                for (const res of settledLoads) {
                    if (res.status === 'fulfilled') {
                        if (disposed) {
                            res.value.close();
                        } else {
                            loadedBitmaps.push(res.value);
                            bitmaps.push(res.value);
                        }
                    } else if (firstLoadError === null) {
                        firstLoadError = res.reason;
                    }
                }

                if (disposed || !hostRef.current) {
                    cleanup();
                    return;
                }
                if (firstLoadError !== null || bitmaps.length !== 3) {
                    throw firstLoadError ?? new Error('Failed to load hero parallax layers');
                }

                const [sceneBmp, midBmp, nearBmp] = bitmaps;

                const makeTexture = (bitmap: ImageBitmap) => {
                    const tex = new THREE.Texture(bitmap);
                    tex.colorSpace = THREE.SRGBColorSpace;
                    tex.wrapS = THREE.ClampToEdgeWrapping;
                    tex.wrapT = THREE.ClampToEdgeWrapping;
                    tex.minFilter = THREE.LinearFilter;
                    tex.magFilter = THREE.LinearFilter;
                    tex.generateMipmaps = false;
                    tex.needsUpdate = true;
                    return tex;
                };

                const texScene = makeTexture(sceneBmp);
                const texMid = makeTexture(midBmp);
                const texNear = makeTexture(nearBmp);
                cleanups.push(() => {
                    texScene.dispose();
                    texMid.dispose();
                    texNear.dispose();
                });

                const imageAspect = sceneBmp.width > 0 && sceneBmp.height > 0 ? sceneBmp.width / sceneBmp.height : 16 / 9;

                const scene = new THREE.Scene();
                const camera = new THREE.PerspectiveCamera(
                    HERO_PARALLAX_CONFIG.fovDeg,
                    initW / initH,
                    0.1,
                    100,
                );
                camera.position.set(0, 0, HERO_PARALLAX_CONFIG.cameraZ);

                const geoScene = new THREE.PlaneGeometry(1, 1);
                const geoMid = new THREE.PlaneGeometry(1, 1);
                const geoNear = new THREE.PlaneGeometry(1, 1);
                cleanups.push(() => {
                    geoScene.dispose();
                    geoMid.dispose();
                    geoNear.dispose();
                });

                const matScene = new THREE.MeshBasicMaterial({
                    map: texScene,
                    transparent: false,
                    depthWrite: true,
                });
                const matMid = new THREE.MeshBasicMaterial({
                    map: texMid,
                    transparent: true,
                    depthWrite: false,
                });
                const matNear = new THREE.MeshBasicMaterial({
                    map: texNear,
                    transparent: true,
                    depthWrite: false,
                });
                cleanups.push(() => {
                    matScene.dispose();
                    matMid.dispose();
                    matNear.dispose();
                });

                const meshScene = new THREE.Mesh(geoScene, matScene);
                const meshMid = new THREE.Mesh(geoMid, matMid);
                const meshNear = new THREE.Mesh(geoNear, matNear);

                meshScene.renderOrder = 0;
                meshMid.renderOrder = 1;
                meshNear.renderOrder = 2;

                scene.add(meshScene, meshMid, meshNear);

                let curViewportW = initW;
                let curViewportH = initH;
                let curViewW = 1;
                let curViewH = 1;

                let normX = 0;
                let normY = 0;
                let targetNormX = 0;
                let targetNormY = 0;

                const syncCamera = () => {
                    const cam = computeOffAxisCamera(
                        curViewW,
                        curViewH,
                        curViewportW,
                        curViewportH,
                        normX,
                        normY,
                    );
                    camera.position.set(cam.camX, cam.camY, HERO_PARALLAX_CONFIG.cameraZ);
                    camera.setViewOffset(
                        curViewportW,
                        curViewportH,
                        cam.viewOffsetX,
                        cam.viewOffsetY,
                        curViewportW,
                        curViewportH,
                    );
                    camera.updateProjectionMatrix();
                };

                const applyLayout = (w: number, h: number) => {
                    curViewportW = Math.max(1, w);
                    curViewportH = Math.max(1, h);

                    renderer.setSize(curViewportW, curViewportH, false);
                    camera.aspect = curViewportW / curViewportH;

                    const fit = computeCoverPlaneSize(
                        curViewportW,
                        curViewportH,
                        imageAspect,
                        HERO_PARALLAX_CONFIG.cameraZ,
                        HERO_PARALLAX_CONFIG.fovDeg,
                    );
                    curViewW = fit.viewW;
                    curViewH = fit.viewH;

                    const layers = [
                        [meshScene, HERO_PARALLAX_CONFIG.depths.scene],
                        [meshMid, HERO_PARALLAX_CONFIG.depths.mid],
                        [meshNear, HERO_PARALLAX_CONFIG.depths.near],
                    ] as const;
                    for (const [mesh, depth] of layers) {
                        const tf = computeLayerTransform(fit.planeW, fit.planeH, depth);
                        mesh.position.set(0, 0, tf.z);
                        mesh.scale.set(tf.width, tf.height, 1);
                    }

                    syncCamera();
                };

                applyLayout(initW, initH);

                const resizeObserver = new ResizeObserver(() => {
                    if (disposed || !hostRef.current) return;
                    applyLayout(hostRef.current.clientWidth, hostRef.current.clientHeight);
                    renderer.render(scene, camera);
                });
                resizeObserver.observe(container);
                cleanups.push(() => resizeObserver.disconnect());

                // Render frame 0 immediately
                renderer.render(scene, camera);

                if (reduceMotion) {
                    setReady(true);
                    markHeroReady(() => !disposed && mountedRef.current);
                    return;
                }

                let inView = true;
                let running = false;
                let lastTickMs = performance.now();
                const SETTLE_EPS = 1e-4;

                const isSettled = () =>
                    Math.abs(normX - targetNormX) < SETTLE_EPS &&
                    Math.abs(normY - targetNormY) < SETTLE_EPS;

                const tick = (nowMs: number) => {
                    const dt = (nowMs - lastTickMs) / 1000;
                    lastTickMs = nowMs;

                    if (isSettled()) {
                        normX = targetNormX;
                        normY = targetNormY;
                        syncCamera();
                        renderer.render(scene, camera);
                        running = false;
                        renderer.setAnimationLoop(null);
                        return;
                    }

                    normX = smoothParallaxStep(normX, targetNormX, dt);
                    normY = smoothParallaxStep(normY, targetNormY, dt);
                    syncCamera();
                    renderer.render(scene, camera);
                };

                const syncLoop = () => {
                    if (disposed) return;
                    const shouldRun = inView && !document.hidden && !isSettled();
                    if (shouldRun && !running) {
                        running = true;
                        lastTickMs = performance.now();
                        renderer.setAnimationLoop(tick);
                    } else if (!shouldRun && running) {
                        running = false;
                        renderer.setAnimationLoop(null);
                    }
                };

                const intersectionObserver = new IntersectionObserver(
                    ([entry]) => {
                        inView = entry.isIntersecting;
                        syncLoop();
                    },
                    { threshold: 0.05 },
                );
                intersectionObserver.observe(container);

                const onVisibilityChange = () => syncLoop();
                const onPointerMove = (event: PointerEvent) => {
                    if (!inView || document.hidden) return;
                    targetNormX = (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
                    targetNormY = (event.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
                    syncLoop();
                };
                const onPointerLeave = () => {
                    targetNormX = 0;
                    targetNormY = 0;
                    syncLoop();
                };
                const onKeyDown = (event: KeyboardEvent) => {
                    if (!inView || document.hidden) return;
                    if (event.key === 'ArrowLeft') targetNormX = Math.max(-1, targetNormX - 0.25);
                    else if (event.key === 'ArrowRight') targetNormX = Math.min(1, targetNormX + 0.25);
                    else if (event.key === 'ArrowUp') targetNormY = Math.max(-1, targetNormY - 0.25);
                    else if (event.key === 'ArrowDown') targetNormY = Math.min(1, targetNormY + 0.25);
                    else return;
                    syncLoop();
                };

                document.addEventListener('visibilitychange', onVisibilityChange);
                window.addEventListener('pointermove', onPointerMove, { passive: true });
                document.documentElement.addEventListener('pointerleave', onPointerLeave);
                window.addEventListener('keydown', onKeyDown, { passive: true });

                cleanups.push(() => {
                    intersectionObserver.disconnect();
                    document.removeEventListener('visibilitychange', onVisibilityChange);
                    window.removeEventListener('pointermove', onPointerMove);
                    document.documentElement.removeEventListener('pointerleave', onPointerLeave);
                    window.removeEventListener('keydown', onKeyDown);
                });

                syncLoop();
                setReady(true);
                markHeroReady(() => !disposed && mountedRef.current);
            } catch {
                cleanup();
                if (!disposed) {
                    setFailed(true);
                }
            }
        })();

        return () => {
            disposed = true;
            delete document.body.dataset.heroReady;
            cleanup();
        };
    }, [theme, urls, reduceMotion]);

    return (
        <div className="absolute inset-0 z-0 overflow-hidden select-none pointer-events-none bg-[var(--bg-primary)]">
            <img
                src={urls.scene}
                alt={stillAlt}
                fetchPriority="high"
                onLoad={() => {
                    if (failed) markHeroReady(() => mountedRef.current);
                }}
                className="absolute inset-0 w-full h-full object-cover"
            />
            {!failed && (
                <div
                    ref={hostRef}
                    aria-hidden="true"
                    className="absolute inset-0"
                    style={{
                        opacity: ready ? 1 : 0,
                        transition: reduceMotion ? 'none' : 'opacity 320ms cubic-bezier(0.16, 1, 0.3, 1)',
                    }}
                />
            )}
        </div>
    );
};

export default HeroLayeredParallaxThree;
