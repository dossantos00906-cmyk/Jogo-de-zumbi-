import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Crosshair,
  Heart,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShoppingBag,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { Radar } from './components/Radar';
import { TouchControls } from './components/TouchControls';
import { ZombieGameEngine } from './game/engine';
import { WEAPONS, type HudSnapshot } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ZombieGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new ZombieGameEngine(el, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const accuracy =
    hud && hud.shotsFired > 0 ? Math.min(100, Math.round((hud.shotsHit / hud.shotsFired) * 100)) : 0;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#11151b] text-slate-100">
      {/* Dedicated WebGL canvas mount isolated from React HUD updates */}
      <div ref={mountRef} className="absolute inset-0 z-0" />

      {/* Damage screen vignette */}
      {hud && hud.hitFlash > 0.02 && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            opacity: hud.hitFlash * 0.55,
            background:
              'radial-gradient(circle, rgba(220,38,38,0) 42%, rgba(220,38,38,0.85) 100%)',
          }}
        />
      )}

      {/* WebGL unavailable fallback */}
      {hud?.webglError && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#11151b] p-6 text-center">
          <h1 className="font-display text-3xl font-bold text-amber-400">
            WebGL indisponível
          </h1>
          <p className="mt-3 max-w-md text-sm text-slate-300">
            Seu navegador não conseguiu iniciar o renderizador 3D. Ative a aceleração de hardware
            ou tente abrir em um navegador moderno atualizado.
          </p>
        </div>
      )}

      {/* Title Screen */}
      {hud?.phase === 'title' && !hud.webglError && (
        <div
          className="fixed inset-0 z-20 flex flex-col items-center justify-center p-6"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(17,21,27,0.34) 0%, rgba(11,14,19,0.78) 100%)',
          }}
        >
          <div className="flex max-w-xl flex-col items-center text-center">
            <h1
              className="font-display text-5xl font-bold tracking-tight text-white sm:text-7xl"
              style={{ textWrap: 'balance', textShadow: '0 6px 28px rgba(0,0,0,0.65)' }}
            >
              Zona Morta
            </h1>
            <p className="mt-3 max-w-md text-base text-slate-200 sm:text-lg">
              Sobreviva às ondas de infectados no cruzamento em quarentena.
            </p>

            <button
              type="button"
              onClick={() => engineRef.current?.startNewGame()}
              className="mt-8 inline-flex cursor-pointer items-center gap-2.5 rounded-lg bg-amber-500 px-8 py-3.5 font-display text-lg font-bold text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              <Play className="h-5 w-5 fill-current" />
              Jogar
            </button>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-300 tabular-nums sm:text-sm">
              <span>Recorde: {hud.bestScore.toLocaleString('pt-BR')}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>Melhor onda: {hud.bestWave}</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span>Eliminados: {hud.totalKillsAllTime.toLocaleString('pt-BR')}</span>
            </div>

            <div className="mt-8 text-xs text-slate-400">
              WASD mover · Mouse mirar e atirar · Shift esquiva · G granada · T torreta · B loja · C câmera
            </div>
          </div>
        </div>
      )}

      {/* Active Gameplay HUD */}
      {hud && (hud.phase === 'playing' || hud.phase === 'paused') && (
        <>
          {/* Top-Left: Vitality & Radar */}
          <div className="pointer-events-none fixed left-4 top-4 z-20 flex items-start gap-3">
            <div className="hidden sm:block">
              <Radar blips={hud.radar} playerAngle={hud.playerAngle} />
            </div>

            <div
              className="flex min-w-[168px] flex-col gap-2 rounded-lg border border-white/10 p-3"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
            >
              <div className="flex items-center justify-between text-xs font-medium tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-slate-200">
                  <Heart className="h-3.5 w-3.5 text-emerald-400" />
                  Vida
                </span>
                <span className={hud.hp <= 30 ? 'text-red-400' : 'text-white'}>
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-sm bg-white/10">
                <div
                  className="h-full transition-transform duration-150"
                  style={{
                    transformOrigin: 'left',
                    transform: `scaleX(${Math.max(0, hud.hp / hud.maxHp)})`,
                    backgroundColor: hud.hp <= 30 ? '#ef4444' : '#22c55e',
                  }}
                />
              </div>

              <div className="mt-0.5 flex items-center justify-between text-xs font-medium tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-slate-300">
                  <Shield className="h-3.5 w-3.5 text-sky-400" />
                  Colete
                </span>
                <span className="text-sky-300">{hud.shield}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-sm bg-white/10">
                <div
                  className="h-full transition-transform duration-150"
                  style={{
                    transformOrigin: 'left',
                    transform: `scaleX(${Math.max(0, hud.shield / hud.maxShield)})`,
                    backgroundColor: '#38bdf8',
                  }}
                />
              </div>

              {hud.overchargeLeft > 0 && (
                <div className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-amber-400 tabular-nums">
                  <Zap className="h-3.5 w-3.5" />
                  Dano x2 · {hud.overchargeLeft.toFixed(1)}s
                </div>
              )}
            </div>
          </div>

          {/* Top-Center: Clean Unboxed Wave & Score */}
          <div className="pointer-events-none fixed left-1/2 top-4 z-20 flex -translate-x-1/2 flex-col items-center">
            <div
              className="flex items-center gap-3 rounded-lg border border-white/10 px-4 py-2 text-sm tabular-nums whitespace-nowrap"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
            >
              <span className="font-display font-bold text-amber-400">Onda {hud.wave}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              {hud.waveActive ? (
                <span className="text-slate-200">{hud.zombiesRemaining} restantes</span>
              ) : (
                <span className="text-emerald-400">
                  Próxima em {Math.ceil(hud.waveCountdown)}s
                </span>
              )}
              <span aria-hidden="true" className="hidden text-slate-600 sm:inline">·</span>
              <span className="hidden text-white sm:inline">
                {hud.score.toLocaleString('pt-BR')} pts
              </span>
            </div>

            {!hud.waveActive && hud.waveCountdown > 0.4 && (
              <button
                type="button"
                onClick={() => engineRef.current?.skipWaveCountdown()}
                className="pointer-events-auto mt-2 cursor-pointer rounded-md border border-amber-400/40 px-3 py-1 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500/20"
                style={{ backgroundColor: 'rgba(13, 17, 23, 0.88)' }}
              >
                Iniciar próxima onda
              </button>
            )}

            {hud.bossMaxHp > 0 && hud.bossHp > 0 && (
              <div
                className="mt-2.5 flex w-[min(320px,72vw)] flex-col gap-1 rounded-lg border border-orange-500/45 px-3 py-2"
                style={{ backgroundColor: 'rgba(13, 17, 23, 0.88)' }}
              >
                <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                  <span className="font-display tracking-wide text-orange-400">{hud.bossName}</span>
                  <span className="text-slate-200">
                    {hud.bossHp}/{hud.bossMaxHp}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-sm bg-white/10">
                  <div
                    className="h-full transition-transform duration-150"
                    style={{
                      transformOrigin: 'left',
                      transform: `scaleX(${Math.max(0, hud.bossHp / hud.bossMaxHp)})`,
                      backgroundColor: '#f97316',
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Top-Right: Discreet Utility Buttons */}
          <div className="fixed right-4 top-4 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() => engineRef.current?.toggleCameraMode()}
              title="Alternar câmera (C)"
              aria-label="Alternar câmera"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/12 text-slate-200 transition-colors hover:border-amber-400/50 hover:text-amber-300"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
            >
              <Camera className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              title={hud.muted ? 'Ativar som (M)' : 'Silenciar (M)'}
              aria-label={hud.muted ? 'Ativar som' : 'Silenciar'}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/12 text-slate-200 transition-colors hover:border-amber-400/50 hover:text-amber-300"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
            >
              {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.togglePause()}
              title="Pausar (P / Esc)"
              aria-label="Pausar"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/12 text-slate-200 transition-colors hover:border-amber-400/50 hover:text-amber-300"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.84)' }}
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          {/* Center transient wave banner */}
          {hud.bannerText && (
            <div className="pointer-events-none fixed left-1/2 top-24 z-20 -translate-x-1/2">
              <div
                className="font-display text-2xl font-bold tracking-wide text-amber-300 sm:text-4xl"
                style={{ textShadow: '0 4px 18px rgba(0,0,0,0.8)' }}
              >
                {hud.bannerText}
              </div>
            </div>
          )}

          {/* Mobile virtual controls */}
          <TouchControls
            onMove={(x, z) => engineRef.current?.setTouchMove(x, z)}
            onAimFire={(x, z, firing) => engineRef.current?.setTouchAimFire(x, z, firing)}
          />

          {/* Compact Bottom-Center Dock: Weapons + Ammo + Actions */}
          <div className="fixed bottom-4 left-1/2 z-20 flex max-w-[96vw] -translate-x-1/2 items-center gap-1.5 rounded-xl border border-white/12 p-1.5 sm:gap-2 sm:p-2"
            style={{ backgroundColor: 'rgba(13, 17, 23, 0.9)' }}
          >
            {/* Weapons 1-4 */}
            <div className="flex items-center gap-1">
              {hud.weapons.map((w) => {
                const spec = WEAPONS[w.id];
                const isActive = hud.activeWeapon === w.id;
                const canBuy = !w.unlocked && hud.scrap >= w.unlockCost;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => engineRef.current?.selectWeapon(w.id)}
                    className={`flex min-w-[60px] cursor-pointer flex-col items-start rounded-lg border px-2.5 py-1.5 text-left transition-colors sm:min-w-[88px] ${
                      isActive
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : w.unlocked
                          ? 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
                          : canBuy
                            ? 'border-emerald-400/50 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                            : 'border-white/5 bg-white/[0.02] text-slate-500'
                    }`}
                  >
                    <span className="flex w-full items-center justify-between text-[10px] font-medium tabular-nums">
                      <span>{spec.slot}</span>
                      {w.unlocked ? (
                        <span className={isActive ? 'text-amber-300' : 'text-slate-400'}>
                          {w.mag}/{w.infinite ? '∞' : w.reserve}
                        </span>
                      ) : (
                        <span>{w.unlockCost}</span>
                      )}
                    </span>
                    <span className="truncate text-xs font-semibold whitespace-nowrap">
                      {spec.shortName}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="hidden h-9 w-px bg-white/12 sm:block" />

            {/* Tactical actions */}
            <button
              type="button"
              onClick={() => engineRef.current?.throwGrenade()}
              className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-amber-400/40 whitespace-nowrap"
              title="Lançar granada (G ou Botão Direito)"
            >
              <span className="text-[10px] text-slate-400">G</span>
              <span className="font-semibold tabular-nums">Gran. {hud.grenades}</span>
            </button>

            <button
              type="button"
              onClick={() => engineRef.current?.deployTurret()}
              className="hidden cursor-pointer flex-col items-center justify-center rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 transition-colors hover:border-sky-400/50 whitespace-nowrap sm:flex"
              title={`Implantar torreta (${hud.upgradeCosts.turret} sucata) — Tecla T`}
            >
              <span className="text-[10px] text-slate-400">T · {hud.upgradeCosts.turret}</span>
              <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                <Crosshair className="h-3 w-3 text-sky-400" />
                {hud.activeTurrets}/{hud.maxTurrets}
              </span>
            </button>

            <button
              type="button"
              onClick={() => engineRef.current?.toggleShop()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap ${
                hud.shopOpen
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-white/10 bg-white/5 text-amber-300 hover:border-amber-400/50'
              }`}
              title="Abrir melhorias (B)"
            >
              <span className="inline-flex items-center gap-1 text-[10px] text-slate-300">
                <ShoppingBag className="h-3 w-3" /> B
              </span>
              <span className="font-semibold tabular-nums">{hud.scrap} suc.</span>
            </button>
          </div>

          {/* Reload indicator just above dock */}
          {hud.reloading && (
            <div className="pointer-events-none fixed bottom-20 left-1/2 z-20 -translate-x-1/2">
              <div
                className="flex items-center gap-2 rounded-md border border-amber-400/40 px-3 py-1 text-xs font-medium text-amber-300"
                style={{ backgroundColor: 'rgba(13, 17, 23, 0.9)' }}
              >
                <span>Recarregando</span>
                <div className="h-1.5 w-20 overflow-hidden rounded-sm bg-white/15">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Shop / Upgrade Panel */}
          {hud.shopOpen && hud.phase === 'playing' && (
            <div
              className="fixed bottom-24 left-1/2 z-30 w-[min(560px,94vw)] -translate-x-1/2 rounded-xl border border-white/15 p-4"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.96)' }}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-amber-400" />
                  <h2 className="font-display text-lg font-bold text-white">Melhorias</h2>
                  <span className="text-xs text-amber-300 tabular-nums">
                    · {hud.scrap} sucata disponível
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleShop()}
                  className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                  aria-label="Fechar melhorias"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <ShopButton
                  title="Kit Médico + Colete"
                  subtitle="+45 vida · +25 colete"
                  cost={hud.upgradeCosts.heal}
                  canAfford={hud.scrap >= hud.upgradeCosts.heal && (hud.hp < hud.maxHp || hud.shield < hud.maxShield)}
                  onClick={() => engineRef.current?.buyUpgrade('heal')}
                />
                <ShopButton
                  title="Munição Completa"
                  subtitle="Recarrega reservas"
                  cost={hud.upgradeCosts.ammo}
                  canAfford={hud.scrap >= hud.upgradeCosts.ammo}
                  onClick={() => engineRef.current?.buyUpgrade('ammo')}
                />
                <ShopButton
                  title="+2 Granadas"
                  subtitle={`Atual: ${hud.grenades}`}
                  cost={hud.upgradeCosts.grenade}
                  canAfford={hud.scrap >= hud.upgradeCosts.grenade}
                  onClick={() => engineRef.current?.buyUpgrade('grenade')}
                />
                <ShopButton
                  title={`Dano Nv.${hud.damageLevel + 1}`}
                  subtitle="+22% dano base"
                  cost={hud.upgradeCosts.damage}
                  canAfford={hud.scrap >= hud.upgradeCosts.damage}
                  onClick={() => engineRef.current?.buyUpgrade('damage')}
                />
                <ShopButton
                  title={hud.speedLevel >= 5 ? 'Agilidade Máx.' : `Agilidade Nv.${hud.speedLevel + 1}`}
                  subtitle={hud.speedLevel >= 5 ? 'Limite atingido' : 'Corre mais rápido'}
                  cost={hud.upgradeCosts.speed}
                  canAfford={hud.scrap >= hud.upgradeCosts.speed && hud.speedLevel < 5}
                  onClick={() => engineRef.current?.buyUpgrade('speed')}
                />
                <ShopButton
                  title="Torreta Automática"
                  subtitle={`Ativas: ${hud.activeTurrets}/${hud.maxTurrets}`}
                  cost={hud.upgradeCosts.turret}
                  canAfford={hud.scrap >= hud.upgradeCosts.turret && hud.activeTurrets < hud.maxTurrets}
                  onClick={() => engineRef.current?.buyUpgrade('turret')}
                />
              </div>
            </div>
          )}
        </>
      )}

      {/* Pause Overlay */}
      {hud?.phase === 'paused' && (
        <div
          className="fixed inset-0 z-30 flex flex-col items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(11, 14, 19, 0.78)' }}
        >
          <div className="flex w-full max-w-sm flex-col items-center rounded-xl border border-white/15 bg-[#151a22] p-6 text-center">
            <h2 className="font-display text-3xl font-bold text-white">Pausado</h2>
            <p className="mt-2 text-sm text-slate-300 tabular-nums">
              Onda {hud.wave} · {hud.score.toLocaleString('pt-BR')} pts · {hud.kills} eliminados
            </p>
            <div className="mt-6 flex w-full flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 font-display text-base font-bold text-slate-950 transition-colors hover:bg-amber-400"
              >
                <Play className="h-4 w-4 fill-current" />
                Continuar
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startNewGame()}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                <RotateCcw className="h-4 w-4" />
                Reiniciar partida
              </button>
            </div>
            <p className="mt-5 text-xs text-slate-400">
              WASD mover · Mouse atirar · R recarregar · Shift esquiva · G granada · T torreta · B loja
            </p>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {hud?.phase === 'gameover' && (
        <div
          className="fixed inset-0 z-30 flex flex-col items-center justify-center p-6"
          style={{ backgroundColor: 'rgba(11, 14, 19, 0.84)' }}
        >
          <div className="flex w-full max-w-md flex-col items-center rounded-xl border border-white/15 bg-[#151a22] p-7 text-center">
            <h2 className="font-display text-4xl font-bold text-red-400">Fim de jogo</h2>
            {hud.isNewRecord && (
              <p className="mt-1.5 text-sm font-semibold text-amber-400">Novo recorde local!</p>
            )}

            <div className="mt-6 grid w-full grid-cols-2 gap-4 border-y border-white/10 py-5 text-sm tabular-nums">
              <div>
                <div className="text-xs text-slate-400">Pontuação</div>
                <div className="mt-0.5 font-display text-2xl font-bold text-white">
                  {hud.score.toLocaleString('pt-BR')}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Onda alcançada</div>
                <div className="mt-0.5 font-display text-2xl font-bold text-amber-400">
                  {hud.wave}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Eliminados</div>
                <div className="mt-0.5 font-display text-xl font-bold text-slate-100">
                  {hud.kills}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Precisão</div>
                <div className="mt-0.5 font-display text-xl font-bold text-slate-100">
                  {accuracy}%
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-3 text-xs text-slate-400 tabular-nums">
              <span>Recorde: {hud.bestScore.toLocaleString('pt-BR')}</span>
              <span aria-hidden="true">·</span>
              <span>Melhor onda: {hud.bestWave}</span>
            </div>

            <button
              type="button"
              onClick={() => engineRef.current?.startNewGame()}
              className="mt-6 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-6 py-3.5 font-display text-base font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              Jogar novamente
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface ShopButtonProps {
  title: string;
  subtitle: string;
  cost: number;
  canAfford: boolean;
  onClick: () => void;
}

function ShopButton({ title, subtitle, cost, canAfford, onClick }: ShopButtonProps) {
  return (
    <button
      type="button"
      disabled={!canAfford}
      onClick={onClick}
      className={`flex flex-col items-start rounded-lg border p-2.5 text-left transition-colors ${
        canAfford
          ? 'cursor-pointer border-white/15 bg-white/5 hover:border-amber-400/60 hover:bg-amber-500/10'
          : 'cursor-not-allowed border-white/5 bg-white/[0.02] opacity-45'
      }`}
    >
      <span className="text-xs font-semibold text-white">{title}</span>
      <span className="mt-0.5 text-[11px] text-slate-400">{subtitle}</span>
      <span className="mt-2 text-xs font-bold text-amber-300 tabular-nums">{cost} sucata</span>
    </button>
  );
}
