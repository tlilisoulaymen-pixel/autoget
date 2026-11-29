'use client'

import { Suspense, lazy } from 'react'
import type { Application } from '@splinetool/runtime'
const Spline = lazy(() => import('@splinetool/react-spline'))

interface SplineSceneProps {
  scene: string
  className?: string
  renderOnDemand?: boolean
  /** Fires once the scene has loaded, passing the live Spline Application instance. */
  onLoad?: (spline?: Application) => void
}

export function SplineScene({ scene, className, renderOnDemand, onLoad }: SplineSceneProps) {
  return (
    <Suspense
      fallback={
        <div className="w-full h-full flex items-center justify-center">
          <span className="loader"></span>
        </div>
      }
    >
      <Spline
        scene={scene}
        className={className}
        renderOnDemand={renderOnDemand}
        onLoad={onLoad ? (app) => onLoad(app) : undefined}
      />
    </Suspense>
  )
}
