import { block, type ScriptDocument } from './model';
export function sampleDocument(): ScriptDocument {
  return { type: 'doc', content: [
    block('action', 'FADE IN:'),
    block('sceneHeading', 'EXT. VIJAYAWADA BUS STAND - MORNING'),
    block('action', 'The bus stand is packed with people, buses and loud announcements. A young man, KIRAN (28), with a backpack, looks around anxiously.'),
    block('character', 'KIRAN'), block('parenthetical', '(into phone)'), block('dialogue', 'Yes, I’ve reached... Where are you?'),
    block('action', 'A girl, SWATHI (26), walks towards him through the crowd, smiling.'),
    block('character', 'SWATHI'), block('dialogue', 'Sorry! Traffic was crazy.'),
    block('character', 'KIRAN'), block('dialogue', 'It’s okay. I thought you changed your mind.'),
    block('character', 'SWATHI'), block('parenthetical', '(teasing)'), block('dialogue', 'Not that easy.'),
    block('action', 'They share a brief, comfortable silence.'),
    block('sceneHeading', 'INT. BUS - CONTINUOUS'), block('action', 'Kiran and Swathi take their seats by the window. The bus starts moving.'),
    block('character', 'SWATHI'), block('dialogue', 'ఈ ప్రయాణం ఎప్పటికీ గుర్తుండిపోతుంది.'),
    block('character', 'KIRAN'), block('dialogue', 'Then let’s make it a good one.'),
    block('sceneHeading', 'EXT. RIVER BRIDGE - DAY'), block('action', 'The Krishna river shimmers below. Swathi leans toward the window, watching the city disappear.'),
    block('sceneHeading', 'INT. LODGE ROOM - EVENING'), block('action', 'Two bags by the door. An old ceiling fan turns slowly.'),
    block('sceneHeading', 'EXT. TEMPLE STEPS - DUSK'), block('action', 'They sit on the warm stone steps as the evening bells begin.'),
    block('sceneHeading', 'INT. TEA STALL - NIGHT'), block('action', 'Steam rises from two glasses. Neither of them is in a hurry.'),
    block('sceneHeading', 'EXT. VILLAGE ROAD - NEXT DAY'), block('action', 'A narrow road winds through the waking village.'),
    block('sceneHeading', 'INT. OLD HOUSE - DAY'), block('action', 'Kiran pushes open the wooden door. Dust dances in the light.'),
    block('sceneHeading', 'EXT. FIELDS - EVENING'), block('action', 'The fields glow gold. Swathi walks a few steps ahead.'),
    block('sceneHeading', 'INT. BUS - NIGHT'), block('action', 'The road rolls by in darkness. Swathi rests her head against the window.'),
    block('sceneHeading', 'EXT. VIJAYAWADA - NIGHT'), block('action', 'Back where they began. This time, neither is looking for the other.'), block('transition', 'FADE OUT.'),
  ] };
}
