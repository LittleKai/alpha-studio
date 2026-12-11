import React, { memo, useEffect, useState } from 'react';
import HeroLayeredParallaxThree from './HeroLayeredParallaxThree';

interface HeroCinemaVideoProps {
    /** Đổi theme phải kèm `key={theme}` ở phía cha để reset scene parallax. */
    theme: 'light' | 'dark';
    stillAlt: string;
}

const getInitialReducedMotion = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false;

const HeroCinemaVideo: React.FC<HeroCinemaVideoProps> = ({ theme, stillAlt }) => {
    const [reduceMotion, setReduceMotion] = useState(getInitialReducedMotion);

    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
        const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
        const sync = () => setReduceMotion(motionQuery.matches);
        sync();
        motionQuery.addEventListener('change', sync);
        return () => motionQuery.removeEventListener('change', sync);
    }, []);

    return (
        <HeroLayeredParallaxThree
            theme={theme}
            stillAlt={stillAlt}
            reduceMotion={reduceMotion}
        />
    );
};

export default memo(HeroCinemaVideo);
