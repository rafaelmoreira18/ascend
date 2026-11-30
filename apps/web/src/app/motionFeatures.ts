/**
 * The part of `motion` that actually animates (`m` components are inert shells without it). It is loaded
 * after the first paint, which keeps it out of the initial bundle.
 */
export { domAnimation as default } from 'motion/react';
