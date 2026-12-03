'use client'

import { ShaderEffect } from '@figma/expressive-components'
import {
  manifest,
  render,
  setup,
} from '../../../lib/custom-effects/CodeComponentId_ef36259fe6234eefc467a13193e7fb6ffc6f04e7_8354'

export function LpShader() {
  return (
    <ShaderEffect
      className="pointer-events-none absolute -inset-x-8 -inset-y-20 z-20 opacity-70"
      shaders={[
        {
          setup,
          render,
          manifest,
          params: {
            speed: 0.5,
            lightSource: { x: 50, y: -30, radius: 60.28662109375, angle: 87.16056060791016 },
            inputMode: 0,
            intensity: 0.2,
            threshold: 0.5,
            beamSoftness: 0.5,
            color1: { r: 0.10196078568696976, g: 0.7372549176216125, b: 0.9960784316062927, a: 1 },
            colorBlend: 0,
            spread: 0.5,
            glow: 0.5,
            color2: { r: 0.6352941393852234, g: 0.3490196168422699, b: 1, a: 1 },
            density: 0.5,
          },
        },
      ]}
    >
      <img
        alt=""
        className="pointer-events-none h-full w-full object-cover"
        src="/assets/6bce0.svg"
      />
    </ShaderEffect>
  )
}
