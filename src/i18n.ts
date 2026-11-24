import { state } from './config/matchConfig';

const strings = {
  press: ['Pulsa cualquier tecla', 'Press any key'], local: ['Partida local', 'Local match'], how: ['Cómo jugar', 'How to play'], options: ['Opciones', 'Options'], credits: ['Créditos', 'Credits'], exit: ['Salir', 'Exit'],
  localDesc: ['Configura una partida local.', 'Set up a local match.'], howDesc: ['Descubre los controles.', 'Learn the controls.'], optionsDesc: ['Ajusta tu experiencia.', 'Adjust your experience.'], creditsDesc: ['Sobre Killsect.', 'About Killsect.'],
  creditsText: ['Killsect · creado con Phaser', 'Killsect · made with Phaser'], close: ['Cerrar', 'Close'], setup: ['Preparar partida', 'Match setup'], planet: ['Planeta', 'Planet'], random: ['Aleatorio', 'Random'], small: ['Pequeño', 'Small'], medium: ['Mediano', 'Medium'], large: ['Grande', 'Large'], seed: ['Semilla', 'Seed'],
  teams: ['Equipos', 'Teams'], team: ['Equipo', 'Team'], insects: ['Insectos', 'Insects'], quick: ['Ajustes rápidos', 'Quick settings'], hp: ['Vida', 'HP'], time: ['Tiempo', 'Turn time'], wins: ['Victorias', 'Wins'], start: ['Empezar', 'Start'], back: ['Volver', 'Back'],
  paused: ['Pausa', 'Paused'], resume: ['Continuar', 'Resume'], abandon: ['Abandonar', 'Leave match'], volume: ['Volumen', 'Volume'], language: ['Idioma', 'Language'], hints: ['Mostrar pistas', 'Show hints'], on: ['Sí', 'On'], off: ['No', 'Off'], accept: ['Aceptar', 'Accept'],
  controls: ['A/D: caminar · W/Espacio: saltar o volar\nQ/E: apuntar · clic/Enter: disparar o pulverizar\nArmas: elige, usa Alas y mantén Volar para impulsarte\nEl viento mueve la bazuca y el gas\nRueda: zoom · Esc: pausa', 'A/D: walk · W/Space: jump or fly\nQ/E: aim · click/Enter: fire or spray\nWeapons: select Wings and hold Fly to thrust\nWind moves bazooka shots and gas\nWheel: zoom · Esc: pause'],
  goal: ['Partida por turnos: elimina al otro equipo o conserva más vida total cuando se agote el reloj. ¡La gravedad curva los proyectiles hacia la superficie!', 'Turn-based match: eliminate the other team or have the most total HP when the clock runs out. Gravity curves projectiles toward the surface!'],
  gameHint: ['A/D caminar · W/Espacio saltar · Q/E apuntar · mantén clic/Enter para disparar', 'A/D walk · W/Space jump · Q/E aim · hold Click/Enter to fire'],
  matchTime: ['Partida', 'Match'], round: ['Ronda', 'Round'], draw: ['Empate', 'Draw'], winner: ['Ganador', 'Winner'], rematch: ['Revancha', 'Rematch'], menu: ['Menú', 'Menu'],
  beetle: ['Escarabajo', 'Beetle'], ant: ['Hormiga', 'Ant'], ladybug: ['Mariquita', 'Ladybug'], mantis: ['Mantis', 'Mantis'],
  bee: ['Abeja', 'Bee'], wasp: ['Avispa', 'Wasp'], butterfly: ['Mariposa', 'Butterfly'], moth: ['Polilla', 'Moth'],
  cockroach: ['Cucaracha', 'Cockroach'], grasshopper: ['Saltamontes', 'Grasshopper'], cricket: ['Grillo', 'Cricket'],
  dragonfly: ['Libélula', 'Dragonfly'], speciesFly: ['Mosca', 'Fly'], mosquito: ['Mosquito', 'Mosquito'], earwig: ['Tijereta', 'Earwig'],
  music: ['Música', 'Music'], sfx: ['Efectos', 'SFX'],
  bazooka: ['Bazuca Bellota', 'Acorn Bazooka'], weapons: ['Armas', 'Weapons'],
  low: ['Bajo', 'Low'], high: ['Alto', 'High'],
  gall: ['Agalla Explosiva', 'Oak-Gall Grenade'], eggSac: ['Saco de Huevos', 'Egg Sac'], skip: ['Pasar turno', 'Skip Turn'],
  spit: ['Escupitajo Fórmico', 'Formic Spit'], kick: ['Patada de Saltamontes', 'Hopper Kick'],
  cocoon: ['Capullo Explosivo', 'Blast Cocoon'], pit: ['Trampa de Hormiga León', 'Antlion Pit'],
  insecticide: ['Insecticida', 'Bug Spray'], flamethrower: ['Lanzallamas', 'Flamethrower'],
  wings: ['Alas', 'Wing Burst'], fly: ['Volar', 'Fly'],
  invalidPlacement: ['Elige suelo cercano', 'Choose nearby ground'],
  ammo: ['Munición', 'Ammo'], delay: ['Espera', 'Delay'],
} as const;
export type TextKey = keyof typeof strings;
export function t(key: TextKey): string { return strings[key][state.settings.language === 'es' ? 0 : 1]; }