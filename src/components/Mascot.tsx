import { motion } from 'motion/react';

export type MascotState = 'stable' | 'warning' | 'critical';

export interface MascotProps {
  state: MascotState;
  className?: string;
}

export const AeroMascot = ({ state, className }: MascotProps) => {
  const themes: Record<MascotState, { primary: string; glow: string; eyeColor: string; aura: string }> = {
    stable: {
      primary: 'bg-emerald-500',
      glow: 'shadow-[0_0_50px_rgba(16,185,129,0.3)]',
      eyeColor: '#10b981',
      aura: 'bg-emerald-500/10',
    },
    warning: {
      primary: 'bg-amber-500',
      glow: 'shadow-[0_0_50px_rgba(245,158,11,0.3)]',
      eyeColor: '#f59e0b',
      aura: 'bg-amber-500/10',
    },
    critical: {
      primary: 'bg-red-500',
      glow: 'shadow-[0_0_60px_rgba(239,68,68,0.5)]',
      eyeColor: '#ef4444',
      aura: 'bg-red-500/20',
    }
  };

  const theme = themes[state];

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      {/* Background Aura */}
      <motion.div
        animate={{ 
          scale: [1, 1.2, 1],
          opacity: [0.1, 0.2, 0.1]
        }}
        transition={{ duration: 4, repeat: Infinity }}
        className={`absolute inset-0 rounded-full blur-[60px] ${theme.aura}`}
      />

      {/* Main Floating Body */}
      <motion.div
        animate={{ 
          y: state === 'critical' ? [-2, 2, -2] : [-10, 10, -10],
          rotate: state === 'warning' ? [0, 2, -2, 0] : 0
        }}
        transition={{ 
          duration: state === 'critical' ? 0.2 : 5, 
          repeat: Infinity, 
          ease: "easeInOut" 
        }}
        className="relative z-10 w-32 h-32 md:w-48 md:h-48"
      >
        {/* Robot Shell */}
        <div className={`w-full h-full rounded-full bg-[#1a1a1a] border-4 border-white/10 ${theme.glow} relative overflow-hidden flex items-center justify-center`}>
          {/* Internal Scan lines effect */}
          <div className="absolute inset-0 opacity-10 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-size-[100%_4px,3px_100%]" />
          
          {/* Face Screen */}
          <motion.div 
             animate={{ 
               scale: state === 'critical' ? [1, 1.05, 1] : 1,
               backgroundColor: state === 'critical' ? 'rgba(239, 68, 68, 0.05)' : 'rgba(0,0,0,0.5)'
             }}
             className="w-[85%] h-[85%] rounded-full bg-black/50 border border-white/5 flex flex-col items-center justify-center gap-2"
          >
            {/* Eyes */}
            <div className="flex gap-6 md:gap-10">
              <Eye state={state} color={theme.eyeColor} />
              <Eye state={state} color={theme.eyeColor} />
            </div>

            {/* Mouth / Status Line */}
            <motion.div 
              animate={state === 'stable' ? {
                width: [20, 30, 20],
                opacity: [0.3, 0.6, 0.3]
              } : state === 'warning' ? {
                width: [15, 15],
                rotate: [0, 5, -5, 0],
                opacity: 0.8
              } : {
                width: [40, 20, 40],
                opacity: [1, 0.5, 1],
                scaleY: [1, 2, 1]
              }}
              transition={{ duration: 2, repeat: Infinity }}
              className={`h-0.5 rounded-full ${theme.primary}`}
            />
          </motion.div>

          {/* Reflection */}
          <div className="absolute top-4 left-6 w-12 h-6 bg-white/10 rounded-full blur-md -rotate-45" />
        </div>

        {/* Floating Rings */}
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
          className="absolute -inset-4 border border-white/5 rounded-full pointer-events-none"
        />
        <motion.div 
          animate={{ rotate: -360 }}
          transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
          className="absolute -inset-8 border border-white/5 rounded-full border-dashed pointer-events-none"
        />
      </motion.div>
    </div>
  );
};

const Eye = ({ state, color }: { state: MascotState; color: string }) => {
  const variants = {
    stable: {
      height: [12, 12, 2, 12],
      scaleY: 1,
      rotate: 0,
    },
    warning: {
      height: 8,
      scaleY: 1,
      rotate: 0,
      y: 2
    },
    critical: {
      height: 16,
      scaleY: [1, 1.5, 1],
      rotate: [0, 45, -45, 0],
    }
  };

  return (
    <motion.div
      animate={variants[state]}
      transition={{ 
        duration: state === 'stable' ? 4 : 0.5, 
        repeat: Infinity,
        times: state === 'stable' ? [0, 0.9, 0.95, 1] : undefined
      }}
      style={{ backgroundColor: color }}
      className="w-3 md:w-4 rounded-full shadow-[0_0_15px_currentColor]"
    />
  );
};
