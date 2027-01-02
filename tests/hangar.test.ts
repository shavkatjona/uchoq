import { Group, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { berth } from '../src/world/hangar';

describe('the place for the jet in the hangar', () => {
  const scene = new Scene(), world = new Scene(), room = new Group(), jets = [new Group(), new Group(), new Group(), new Group()], stand = berth(scene);
  scene.add(room);
  const here = () => jets.filter((g) => g.parent === scene);

  it('never holds more than one, whichever way they change', () => {
    for (const n of [0, 1, 2, 3, 0, 0, 2, 1, 3]) { stand.put(jets[n]); expect(here()).toEqual([jets[n]]); }
    // The next one is taken up in the world first, as the game does.
    stand.clear(); world.add(jets[1]); stand.put(jets[1]);
    expect(here()).toEqual([jets[1]]); expect(world.children).toEqual([]); expect(room.parent).toBe(scene);
  });
  it('leaves a jet alone that flies already', () => {
    stand.put(jets[0]); world.add(jets[0]); stand.clear();
    expect(jets[0].parent).toBe(world); expect(here()).toEqual([]);
    stand.put(jets[2]); stand.put(jets[0]);
    expect(here()).toEqual([jets[0]]);
  });
});
