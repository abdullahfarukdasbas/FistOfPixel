// FIST OF PIXEL — giriş noktası.
// Sprite'ları bir kez üretir, sahneleri kaydeder ve oyunu Ana Menü ile açar.
// URL kısayolları: ?level=<id> (kampanya/test), ?mode=survival, ?mode=bossrush.

import { Game } from './core/Game.js';
import { sprites } from './gfx/SpriteFactory.js';
import { buildPlayerSprites } from './gfx/sprites/playerSprites.js';
import { buildTileSprites } from './gfx/sprites/tileSprites.js';
import { buildPropSprites } from './gfx/sprites/propSprites.js';
import { buildFxSprites } from './gfx/sprites/fxSprites.js';
import { buildEnemySprites } from './gfx/sprites/enemySprites.js';
import { buildBossSprites } from './gfx/sprites/bossSprites.js';
import { buildMiniBossSprites } from './gfx/sprites/miniBossSprites.js';
import { buildCastleSprites } from './gfx/sprites/castleSprites.js';
import { buildShopSprites } from './gfx/sprites/shopSprites.js';
import { buildVillagerSprites } from './gfx/sprites/villagerSprites.js';
import { LevelScene } from './scenes/LevelScene.js';
import { GameOverScene } from './scenes/GameOverScene.js';
import { LevelCompleteScene } from './scenes/LevelCompleteScene.js';
import { ShopMenu } from './ui/ShopMenu.js';
import { MainMenu } from './ui/MainMenu.js';
import { PauseMenu } from './ui/PauseMenu.js';
import { ControlsScreen } from './ui/ControlsScreen.js';
import { AchievementsScreen } from './ui/AchievementsScreen.js';
import { LevelSelect } from './ui/LevelSelect.js';
import { CharacterSelect } from './ui/CharacterSelect.js';
import { SkillTree } from './ui/SkillTree.js';
import { CutsceneScene } from './scenes/CutsceneScene.js';
import { SurvivalMode } from './world/modes/SurvivalMode.js';
import { BossRushMode } from './world/modes/BossRushMode.js';
import { VersusMode } from './world/modes/VersusMode.js';
import { PLAYABLE_IDS, BONUS_IDS } from './world/LevelList.js';

const LEVEL_IDS = [...PLAYABLE_IDS, ...BONUS_IDS, 'test'];

function buildAssets() {
  sprites.addAll(buildPlayerSprites());
  sprites.addAll(buildTileSprites());
  sprites.addAll(buildPropSprites());
  sprites.addAll(buildFxSprites());
  sprites.addAll(buildEnemySprites());
  sprites.addAll(buildBossSprites());
  sprites.addAll(buildMiniBossSprites());
  sprites.addAll(buildCastleSprites());
  sprites.addAll(buildShopSprites());
  sprites.addAll(buildVillagerSprites());
}

function boot() {
  const canvas = document.getElementById('game');
  const crt = document.getElementById('crt');
  buildAssets();
  const game = new Game(canvas, crt);
  game.scenes.register('menu', (g) => new MainMenu(g));
  game.scenes.register('controls', (g) => new ControlsScreen(g));
  game.scenes.register('achievements', (g) => new AchievementsScreen(g));
  game.scenes.register('levelselect', (g) => new LevelSelect(g));
  game.scenes.register('charselect', (g) => new CharacterSelect(g));
  game.scenes.register('skilltree', (g) => new SkillTree(g));
  game.scenes.register('cutscene', (g) => new CutsceneScene(g));
  game.scenes.register('level', (g) => new LevelScene(g));
  game.scenes.register('survival', (g) => new SurvivalMode(g));
  game.scenes.register('bossrush', (g) => new BossRushMode(g));
  game.scenes.register('versus', (g) => new VersusMode(g));
  game.scenes.register('pause', (g) => new PauseMenu(g));
  game.scenes.register('gameover', (g) => new GameOverScene(g));
  game.scenes.register('complete', (g) => new LevelCompleteScene(g));
  game.scenes.register('shop', (g) => new ShopMenu(g));

  const params = new URLSearchParams(window.location.search);
  const q = params.get('level');
  const mode = params.get('mode');
  const ch = params.get('char');
  if (ch) game.save.setCharacter(ch);
  if (mode === 'survival') game.start('survival', { character: game.save.selectedCharacter });
  else if (mode === 'bossrush') game.start('bossrush', { character: game.save.selectedCharacter });
  else if (LEVEL_IDS.includes(q)) game.start('level', { level: q });
  else game.start('menu');

  window.__game = game;
  document.body?.classList?.add('ready');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
