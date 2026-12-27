// Where the garage stands: the lawn west of the mansion, its door towards the street. Shared by the shaders, the ground and the collision.
export const GAR = { x0: -73, x1: -47, z0: -14.96, z1: 17, cx: -60, h: 3.86, door: 4.4, dh: 3.3, wall: .4, y: .06 };
// inside the room or in its doorway, m = margin
export const inGar = (x, z, m = 0) => x > GAR.x0 + m && x < GAR.x1 - m && z > GAR.z0 + m && z < GAR.z1 - m || Math.abs(x - GAR.cx) < GAR.door - m && z >= GAR.z1 - m - .01 && z < GAR.z1 + GAR.wall + .01;
// height of the garage floor and its driveway, 0 elsewhere on that side of the street
export const garY = (x, z) => (x > GAR.x0 - .4 && x < GAR.x1 + .4 && z > GAR.z0 - .4 && z < GAR.z1 + .4 ? GAR.y : Math.abs(x - GAR.cx) < GAR.door + .3 && z >= GAR.z1 && z < 24 ? GAR.y * (24 - z) / (24 - GAR.z1) : 0);
