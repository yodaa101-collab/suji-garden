// Procedural forest stream. No textures, no per-frame allocation.
export function createStream(THREE, opts) {
	opts = opts || {};
	const length = num(opts.length, 60);
	const width = num(opts.width, 4);
	const seed = opts.seed == null ? 1 : opts.seed | 0;
	const quality = opts.quality === 'low' ? 'low' : 'high';
	const center = typeof opts.center === 'function' ? opts.center : function () { return 0; };
	const low = quality === 'low';

	const sun = new THREE.Vector3(0.32, 0.27, 1);
	if (opts.sun && opts.sun.isVector3) sun.copy(opts.sun);
	if (sun.lengthSq() < 1e-8) sun.set(0.32, 0.27, 1);
	sun.normalize();

	const rand = mulberry32(seed);
	const uLap = { value: 0 };
	const uTime = { value: 0, lap: uLap }; // metres already travelled in whole laps: keeps the ripples from jumping
	const uSun = { value: sun };
	const CASC = [
		{ z: length * 0.30, drop: 0.34, steep: 0.42, foam: 2.5 },
		{ z: length * 0.57, drop: 0.26, steep: 0.36, foam: 2.15 }
	];
	const cascData = new Float32Array(8);
	for (let i = 0; i < 2; i++) {
		cascData[i * 4] = CASC[i].z;
		cascData[i * 4 + 1] = CASC[i].steep;
		cascData[i * 4 + 2] = CASC[i].foam;
		cascData[i * 4 + 3] = CASC[i].drop;
	}
	const uCasc = { value: cascData };

	function waterLevel(z) {
		let y = 0;
		for (let i = 0; i < 2; i++) {
			const c = CASC[i];
			y += c.drop * smoother01((z - (c.z - c.steep)) / (c.steep * 2));
		}
		return y;
	}

	// Same curve as demo.html bankY, so the bed can tuck under the moss.
	function bankHeight(dist, z) {
		const base = waterLevel(z) - 0.06;
		if (dist <= 0) return base + dist * 0.08;
		return base + 1.32 * (1 - Math.exp(-dist * 0.62));
	}

	function halfW(z) {
		const n = Math.sin(z * 2 * Math.PI / length + seed * 0.17) * 0.05 + Math.sin(z * 6 * Math.PI / length + 1.7) * 0.03;
		return width * 0.5 * (1 + n);
	}

	function reachOf(z) {
		return halfW(z) + 0.55;
	}

	function frame(z) {
		const e = 0.2;
		const x0 = +center(z - e) || 0;
		const x1 = +center(z + e) || 0;
		let tx = x1 - x0;
		let tz = e * 2;
		const len = Math.hypot(tx, tz) || 1;
		tx /= len;
		tz /= len;
		return { x: +center(z) || 0, tx: tx, tz: tz, rx: tz, rz: -tx };
	}

	// Downhill is toward -Z. Narrow runs and lips are faster; pools below falls are calm.
	function flowSpeed(z) {
		const hw = halfW(z);
		let s = 0.52 * ((width * 0.5) / hw);
		for (let i = 0; i < 2; i++) {
			const c = CASC[i];
			const lip = c.z + c.steep * 0.35;
			const foot = c.z - c.steep;
			const run = Math.exp(-((z - lip) * (z - lip)) / (1.35 * 1.35));
			const pool = Math.exp(-((z - (foot - 1.7)) * (z - (foot - 1.7))) / (2.5 * 2.5));
			s += run * 1.2;
			s *= 1 - pool * 0.64;
		}
		if (s < 0.28) s = 0.28;
		if (s > 2.05) s = 2.05;
		return s;
	}

	function bedY(z, a) {
		const hw = halfW(z);
		const dist = Math.abs(a) * reachOf(z);
		const bankDist = dist - hw;
		const wl = waterLevel(z);
		const u = dist / hw;
		const uC = u < 1 ? u : 1;
		const channel = wl - 0.028 - 0.4 * Math.pow(1 - uC, 1.7);
		const bank = bankHeight(bankDist, z);
		const wob = Math.sin(z * 0.41 + a * 2.4) * 0.008 * (1 - uC);
		let y = channel + wob;
		if (bankDist < 0.08) y = Math.max(y, bank + 0.03);
		if (y > wl - 0.02) y = wl - 0.02;
		if (bankDist > 0.08) {
			const t = smoother01(Math.min(1, (bankDist - 0.08) / 1.25));
			y = y * (1 - t) + (bank - 0.07) * t;
		}
		return y;
	}

	const z0 = 0;
	const z1 = length;
	const segZ = low ? 64 : 150;
	const segX = low ? 10 : 22;
	const detail = low ? 2 : 3;

	const shapes = [
		makeRock(THREE, detail, seed + 11, 1.08, 0.8, 0.96, 0.05),
		makeRock(THREE, detail, seed + 29, 1.4, 0.48, 1.02, 0.038),
		makeRock(THREE, detail, seed + 47, 0.72, 0.64, 1.5, 0.042)
	];

	const placed = [];
	function pushRock(shape, z, across, scale, sink, yawExtra, nestle) {
		if (across < -0.96) across = -0.96;
		if (across > 0.96) across = 0.96;
		const jx = 0.84 + rand() * 0.34;
		const jy = 0.78 + rand() * 0.3;
		const jz = 0.84 + rand() * 0.36;
		const fr = frame(z);
		const hw = halfW(z);
		const x = fr.x + fr.rx * across * hw;
		const zz = z + fr.rz * across * hw;
		const dim = shapes[shape];
		const hy = dim.hy * scale * jy;
		const wy = waterLevel(z);
		const sinkT = sink == null ? 0.66 + rand() * 0.08 : sink;
		const centerY = wy - (sinkT * 2 - 1) * hy;
		const radius = Math.max(dim.hx * jx, dim.hz * jz) * scale * 0.78;
		const gap = nestle ? 0.46 : 0.86;
		for (let i = 0; i < placed.length; i++) {
			const p = placed[i];
			const dx = p.x - x;
			const dz = p.z - zz;
			const minD = (p.radius + radius) * gap;
			if (dx * dx + dz * dz < minD * minD) return false;
		}
		const yaw = Math.atan2(fr.tx, fr.tz) + (yawExtra || 0);
		placed.push({
			shape: shape, x: x, y: centerY, z: zz,
			sx: scale * jx, sy: scale * jy, sz: scale * jz,
			yaw: yaw,
			tilt: (rand() - 0.5) * (nestle ? 0.16 : 0.28),
			tilt2: (rand() - 0.5) * 0.18,
			moss: rand() < 0.14 ? 0.28 + rand() * 0.3 : 0.88 + rand() * 0.24,
			waterY: wy,
			radius: radius,
			tintR: 0.9 + rand() * 0.14,
			tintG: 0.98 + rand() * 0.1,
			tintB: 0.74 + rand() * 0.16
		});
		return true;
	}

	for (let c = 0; c < 2; c++) {
		const lip = CASC[c].z + CASC[c].steep * 0.08;
		const spots = [-0.52, 0.0, 0.54];
		for (let k = 0; k < 3; k++) {
			const across = spots[k] + (rand() - 0.5) * 0.04;
			const scale = 0.22 + rand() * 0.1;
			pushRock(k, lip + (rand() - 0.5) * 0.06, across, scale, 0.7 + rand() * 0.05, (rand() - 0.5) * 0.35, true);
		}
	}
	let guard = 0;
	while (placed.length < 32 && guard < 700) {
		guard++;
		const z = 2.2 + rand() * (length - 5);
		let onLip = false;
		for (let c = 0; c < 2; c++) {
			const lip = CASC[c].z + CASC[c].steep * 0.08;
			if (Math.abs(z - lip) < 1.2) onLip = true;
		}
		if (onLip) continue;
		const bank = rand() < 0.8;
		const side = rand() < 0.5 ? -1 : 1;
		const across = bank ? side * (0.5 + rand() * 0.4) : (rand() - 0.5) * 0.48;
		const roll = rand();
		let scale = roll < 0.3 ? 0.14 + rand() * 0.12 : roll < 0.84 ? 0.24 + rand() * 0.24 : 0.48 + rand() * 0.22;
		const shape = scale > 0.5 ? 1 : scale < 0.22 ? 0 : guard % 3;
		if (!pushRock(shape, z, across, scale, 0.64 + rand() * 0.1, rand() * 6.2, false)) continue;
		if (bank && rand() < 0.42 && placed.length < 32) {
			let da = (rand() < 0.5 ? -1 : 1) * (0.1 + rand() * 0.14);
			if ((across + da) * side < 0.32) da = -da;
			const dz = (rand() < 0.5 ? -1 : 1) * (0.26 + rand() * 0.5);
			pushRock((shape + 1) % 3, z + dz, across + da, scale * (0.52 + rand() * 0.28), 0.68 + rand() * 0.08, rand() * 6.2, true);
		}
	}

	const rockData = new Float32Array(32 * 4);
	const byRad = placed.slice().sort(function (a, b) { return b.radius - a.radius; });
	for (let i = 0; i < 32; i++) {
		const p = byRad[i];
		if (!p) break;
		rockData[i * 4] = p.x;
		rockData[i * 4 + 1] = p.z;
		rockData[i * 4 + 2] = p.radius;
		rockData[i * 4 + 3] = p.waterY;
	}

	const defines = low ? { QUALITY_LOW: 1 } : {};
	const geos = [];
	const mats = [];

	function track(geo, mat) {
		geos.push(geo);
		if (mats.indexOf(mat) < 0) mats.push(mat);
	}

	const group = new THREE.Group();
	group.name = 'stream';

	const bedGeo = buildStrip(THREE, {
		segZ: low ? 40 : 96,
		segX: low ? 14 : 42,
		z0: z0, z1: z1, frame: frame,
		halfAt: reachOf,
		yAt: bedY,
		acrossUv: function (z, a) { return a * reachOf(z) / halfW(z); }
	});
	const bedMat = shaderMat(THREE, {
		uniforms: baseUniforms(THREE, uTime, uSun, {
			uSand: { value: new THREE.Color(0x6a6247) },
			uStone: { value: new THREE.Color(0x3d3f36) },
			uMoss: { value: new THREE.Color(0x2f3f1a) },
			uMossB: { value: new THREE.Color(0x56682c) },
			uEarth: { value: new THREE.Color(0x6d5834) }
		}),
		vertexShader: BED_VERT,
		fragmentShader: BED_FRAG
	});
	const bed = new THREE.Mesh(bedGeo, bedMat);
	bed.frustumCulled = false;
	bed.renderOrder = 0;
	group.add(bed);
	track(bedGeo, bedMat);

	const buckets = [[], [], []];
	for (let i = 0; i < placed.length; i++) buckets[placed[i].shape].push(placed[i]);

	const rockMat = shaderMat(THREE, {
		uniforms: baseUniforms(THREE, uTime, uSun, {
			uWet: { value: new THREE.Color(0x121816) },
			uDry: { value: new THREE.Color(0x5c574e) },
			uMoss: { value: new THREE.Color(0x46a044) },
			uMossLit: { value: new THREE.Color(0xc4e67a) },
			uSunColor: { value: new THREE.Color(0xffc48a) }
		}),
		vertexShader: ROCK_VERT,
		fragmentShader: ROCK_FRAG
	});
	mats.push(rockMat);

	const dummyM = new THREE.Matrix4();
	const dummyP = new THREE.Vector3();
	const dummyQ = new THREE.Quaternion();
	const dummyS = new THREE.Vector3();
	const dummyE = new THREE.Euler();
	const dummyC = new THREE.Color();

	for (let s = 0; s < 3; s++) {
		const list = buckets[s];
		if (!list.length) continue;
		const geo = shapes[s].geo;
		const waterA = new Float32Array(list.length);
		const mossA = new Float32Array(list.length);
		for (let i = 0; i < list.length; i++) {
			waterA[i] = list[i].waterY;
			mossA[i] = list[i].moss;
		}
		geo.setAttribute('aWater', new THREE.InstancedBufferAttribute(waterA, 1));
		geo.setAttribute('aMoss', new THREE.InstancedBufferAttribute(mossA, 1));
		if (opts.rocks === false) continue;
		const mesh = new THREE.InstancedMesh(geo, rockMat, list.length);
		mesh.frustumCulled = false;
		mesh.renderOrder = 1;
		for (let i = 0; i < list.length; i++) {
			const r = list[i];
			dummyE.set(r.tilt, r.yaw, r.tilt2);
			dummyQ.setFromEuler(dummyE);
			dummyP.set(r.x, r.y, r.z);
			dummyS.set(r.sx, r.sy, r.sz);
			dummyM.compose(dummyP, dummyQ, dummyS);
			mesh.setMatrixAt(i, dummyM);
			dummyC.setRGB(r.tintR, r.tintG, r.tintB);
			mesh.setColorAt(i, dummyC);
		}
		mesh.instanceMatrix.needsUpdate = true;
		mesh.instanceColor.needsUpdate = true;
		mesh.computeBoundingSphere();
		group.add(mesh);
		track(geo, rockMat);
	}

	const waterGeo = buildStrip(THREE, {
		segZ: segZ, segX: segX, z0: z0, z1: z1, frame: frame,
		halfAt: halfW,
		yAt: function (z) { return waterLevel(z); },
		speedAt: flowSpeed,
		downstream: true
	});
	const waterUniforms = baseUniforms(THREE, uTime, uSun, {
		uMode: { value: 0 },
		uCasc: uCasc,
		uRocks: { value: rockData },
		uDeep: { value: new THREE.Color(0x123f3a) },
		uShallow: { value: new THREE.Color(0x3f7f72) },
		uBed: { value: new THREE.Color(0x5e6a4a) },
		uFoam: { value: new THREE.Color(0xd5e4dc) },
		uSunColor: { value: new THREE.Color(0xffb15a) },
		uHorizon: { value: new THREE.Color(0xd7ece4) },
		uCanopy: { value: new THREE.Color(0x8fbfb2) },
		uTree: { value: new THREE.Color(0x1c4638) }
	});
	const waterMat = shaderMat(THREE, {
		uniforms: waterUniforms,
		vertexShader: WATER_VERT,
		fragmentShader: WATER_FRAG,
		defines: defines,
		transparent: true,
		depthWrite: true
	});
	const water = new THREE.Mesh(waterGeo, waterMat);
	water.frustumCulled = false;
	water.renderOrder = 2;
	group.add(water);
	track(waterGeo, waterMat);

	const sheetGeo = buildSheets(THREE, CASC, frame, halfW, waterLevel, low);
	const sheetMat = shaderMat(THREE, {
		uniforms: baseUniforms(THREE, uTime, uSun, {
			uMode: { value: 1 },
			uCasc: uCasc,
			uRocks: { value: rockData },
			uDeep: waterUniforms.uDeep,
			uShallow: waterUniforms.uShallow,
			uBed: waterUniforms.uBed,
			uFoam: waterUniforms.uFoam,
			uSunColor: waterUniforms.uSunColor,
			uHorizon: waterUniforms.uHorizon,
			uCanopy: waterUniforms.uCanopy,
			uTree: waterUniforms.uTree
		}),
		vertexShader: WATER_VERT,
		fragmentShader: WATER_FRAG,
		defines: defines,
		transparent: true,
		depthWrite: false,
		side: THREE.DoubleSide
	});
	const sheet = new THREE.Mesh(sheetGeo, sheetMat);
	sheet.frustumCulled = false;
	sheet.renderOrder = 3;
	group.add(sheet);
	track(sheetGeo, sheetMat);

	function update(timeSeconds) {
		uTime.value = timeSeconds;
	}

	function dispose() {
		for (let i = 0; i < geos.length; i++) geos[i].dispose();
		for (let i = 0; i < mats.length; i++) mats[i].dispose();
		group.clear();
	}

	return { group, update, dispose, uLap, placed, waterLevel, halfW };
}

function num(v, d) {
	return typeof v === 'number' && isFinite(v) ? v : d;
}

function smoother01(t) {
	t = t < 0 ? 0 : t > 1 ? 1 : t;
	return t * t * t * (t * (t * 6 - 15) + 10);
}

function mulberry32(seed) {
	let a = seed | 0;
	return function () {
		a = a + 0x6D2B79F5 | 0;
		let t = Math.imul(a ^ a >>> 15, 1 | a);
		t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}

function hash3(ix, iy, iz) {
	let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 1440672751);
	n = Math.imul(n ^ n >>> 13, 1274126177);
	return ((n ^ n >>> 16) >>> 0) / 4294967296;
}

function noise3(x, y, z) {
	const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
	const fx = x - ix, fy = y - iy, fz = z - iz;
	const ux = fx * fx * (3 - 2 * fx);
	const uy = fy * fy * (3 - 2 * fy);
	const uz = fz * fz * (3 - 2 * fz);
	let acc = 0;
	for (let dz = 0; dz <= 1; dz++) {
		for (let dy = 0; dy <= 1; dy++) {
			for (let dx = 0; dx <= 1; dx++) {
				const w = (dx ? ux : 1 - ux) * (dy ? uy : 1 - uy) * (dz ? uz : 1 - uz);
				acc += w * hash3(ix + dx, iy + dy, iz + dz);
			}
		}
	}
	return acc;
}

function relaxRock(geo, amount) {
	const p = geo.attributes.position;
	const index = geo.index.array;
	const count = p.count;
	const acc = new Float32Array(count * 3);
	const n = new Uint16Array(count);
	for (let i = 0; i < index.length; i += 3) {
		const a = index[i], b = index[i + 1], c = index[i + 2];
		const ax = p.getX(a), ay = p.getY(a), az = p.getZ(a);
		const bx = p.getX(b), by = p.getY(b), bz = p.getZ(b);
		const cx = p.getX(c), cy = p.getY(c), cz = p.getZ(c);
		acc[a * 3] += bx + cx; acc[a * 3 + 1] += by + cy; acc[a * 3 + 2] += bz + cz; n[a] += 2;
		acc[b * 3] += ax + cx; acc[b * 3 + 1] += ay + cy; acc[b * 3 + 2] += az + cz; n[b] += 2;
		acc[c * 3] += ax + bx; acc[c * 3 + 1] += ay + by; acc[c * 3 + 2] += az + bz; n[c] += 2;
	}
	for (let i = 0; i < count; i++) {
		const k = n[i] || 1;
		const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
		p.setXYZ(i,
			x + (acc[i * 3] / k - x) * amount,
			y + (acc[i * 3 + 1] / k - y) * amount,
			z + (acc[i * 3 + 2] / k - z) * amount);
	}
	p.needsUpdate = true;
}

// Icosahedron triangles do not share corners; joined corners are what lets the rock shade smoothly.
function weld(THREE, src) {
	const p = src.attributes.position, seen = new Map(), pos = [], index = [];
	for (let i = 0; i < p.count; i++) {
		const v = [p.getX(i), p.getY(i), p.getZ(i)], k = v.map((c) => Math.round(c * 1e4)).join();
		if (!seen.has(k)) { seen.set(k, pos.length / 3); pos.push(...v); }
		index.push(seen.get(k));
	}
	src.dispose();
	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
	geo.setIndex(index);
	return geo;
}

function makeRock(THREE, detail, seed, sx, sy, sz, amp) {
	const geo = weld(THREE, new THREE.IcosahedronGeometry(1, detail));
	const p = geo.attributes.position;
	for (let i = 0; i < p.count; i++) {
		const x = p.getX(i);
		const y = p.getY(i);
		const z = p.getZ(i);
		const r = Math.hypot(x, y, z) || 1;
		const nx = x / r, ny = y / r, nz = z / r;
		const n = noise3(nx * 1.15 + seed, ny * 1.15, nz * 1.15 + seed * 0.37);
		const n2 = noise3(nx * 2.1 + 8.0, ny * 2.1 + seed, nz * 2.1);
		const f = 1 + amp * (n * 2 - 1) + amp * 0.22 * (n2 * 2 - 1);
		const flat = ny < -0.2 ? 1 + (ny + 0.2) * 0.45 : 1;
		p.setXYZ(i, nx * sx * f, ny * sy * f * flat, nz * sz * f);
	}
	p.needsUpdate = true;
	relaxRock(geo, 0.58);
	relaxRock(geo, 0.38);
	geo.computeBoundingBox();
	const bb = geo.boundingBox;
	const cx = (bb.min.x + bb.max.x) * 0.5;
	const cy = (bb.min.y + bb.max.y) * 0.5;
	const cz = (bb.min.z + bb.max.z) * 0.5;
	for (let i = 0; i < p.count; i++) {
		p.setXYZ(i, p.getX(i) - cx, p.getY(i) - cy, p.getZ(i) - cz);
	}
	p.needsUpdate = true;
	geo.computeVertexNormals();
	geo.computeBoundingBox();
	geo.computeBoundingSphere();
	const b = geo.boundingBox;
	return {
		geo: geo,
		hx: (b.max.x - b.min.x) * 0.5,
		hy: (b.max.y - b.min.y) * 0.5,
		hz: (b.max.z - b.min.z) * 0.5
	};
}

function baseUniforms(THREE, uTime, uSun, extra) {
	const u = {
		uTime: uTime,
		uLap: uTime.lap,
		uSun: uSun,
		fogColor: { value: new THREE.Color() },
		fogNear: { value: 1 },
		fogFar: { value: 200 },
		fogDensity: { value: 0.03 }
	};
	for (const k in extra) u[k] = extra[k];
	return u;
}

function shaderMat(THREE, spec) {
	return new THREE.ShaderMaterial({
		uniforms: spec.uniforms,
		vertexShader: spec.vertexShader,
		fragmentShader: spec.fragmentShader,
		defines: spec.defines || {},
		fog: true,
		lights: false,
		precision: 'highp',
		transparent: !!spec.transparent,
		depthWrite: spec.depthWrite !== false,
		depthTest: true,
		side: spec.side || THREE.FrontSide
	});
}

function buildStrip(THREE, spec) {
	const segZ = spec.segZ;
	const segX = spec.segX;
	const nz = segZ + 1;
	const nx = segX + 1;
	const positions = new Float32Array(nz * nx * 3);
	const uvs = new Float32Array(nz * nx * 2);
	const flows = new Float32Array(nz * nx * 2);
	const falls = new Float32Array(nz * nx);
	const indices = [];
	for (let iz = 0; iz < nz; iz++) {
		const z = spec.z0 + (spec.z1 - spec.z0) * (iz / segZ);
		const fr = spec.frame(z);
		const hw = spec.halfAt(z);
		const spd = spec.speedAt ? spec.speedAt(z) : 1;
		const fx = spec.downstream ? -fr.tx : fr.tx;
		const fz = spec.downstream ? -fr.tz : fr.tz;
		for (let ix = 0; ix < nx; ix++) {
			const a = (ix / segX) * 2 - 1;
			const i = iz * nx + ix;
			positions[i * 3] = fr.x + fr.rx * a * hw;
			positions[i * 3 + 1] = spec.yAt(z, a);
			positions[i * 3 + 2] = z + fr.rz * a * hw;
			uvs[i * 2] = spec.acrossUv ? spec.acrossUv(z, a) : a;
			uvs[i * 2 + 1] = z;
			flows[i * 2] = fx * spd;
			flows[i * 2 + 1] = fz * spd;
			falls[i] = 0;
		}
	}
	for (let iz = 0; iz < segZ; iz++) {
		for (let ix = 0; ix < segX; ix++) {
			const a = iz * nx + ix;
			const b = a + 1;
			const c = a + nx;
			const d = c + 1;
			indices.push(a, c, b, b, c, d);
		}
	}
	orientUp(positions, indices);
	return finishGeo(THREE, positions, uvs, flows, falls, indices);
}

function buildSheets(THREE, CASC, frame, halfW, waterLevel, low) {
	const segX = low ? 8 : 18;
	const segV = low ? 8 : 16;
	const nx = segX + 1;
	const nv = segV + 1;
	const count = 2 * nx * nv;
	const positions = new Float32Array(count * 3);
	const uvs = new Float32Array(count * 2);
	const flows = new Float32Array(count * 2);
	const falls = new Float32Array(count);
	const indices = [];
	let base = 0;
	for (let s = 0; s < 2; s++) {
		const c = CASC[s];
		const zTop = c.z + c.steep * 0.5;
		const zBot = c.z - c.steep * 2.15;
		const yTop = waterLevel(zTop);
		const yBot = waterLevel(zBot);
		for (let iv = 0; iv < nv; iv++) {
			const t = iv / segV;
			const zLine = zTop + (zBot - zTop) * t;
			const fr = frame(zLine);
			const spread = 0.56 + t * 0.16;
			const hw = halfW(zLine) * spread;
			const overhang = Math.sin(t * Math.PI) * 0.28 + t * 0.14;
			const y = yTop + (yBot - yTop) * (t * t) + (1 - t) * 0.055;
			for (let ix = 0; ix < nx; ix++) {
				const a = (ix / segX) * 2 - 1;
				const i = base + iv * nx + ix;
				positions[i * 3] = fr.x + fr.rx * a * hw - fr.tx * overhang;
				positions[i * 3 + 1] = y;
				positions[i * 3 + 2] = zLine + fr.rz * a * hw - fr.tz * overhang;
				uvs[i * 2] = a;
				uvs[i * 2 + 1] = zLine;
				flows[i * 2] = -fr.tx;
				flows[i * 2 + 1] = -fr.tz;
				falls[i] = t;
			}
		}
		for (let iv = 0; iv < segV; iv++) {
			for (let ix = 0; ix < segX; ix++) {
				const a = base + iv * nx + ix;
				const b = a + 1;
				const cI = a + nx;
				const d = cI + 1;
				indices.push(a, cI, b, b, cI, d);
			}
		}
		base += nx * nv;
	}
	orientUp(positions, indices);
	return finishGeo(THREE, positions, uvs, flows, falls, indices);
}

function orientUp(positions, indices) {
	if (indices.length < 3) return;
	const ny = faceNy(positions, indices[0], indices[1], indices[2]);
	if (ny < 0) {
		for (let i = 0; i < indices.length; i += 3) {
			const t = indices[i + 1];
			indices[i + 1] = indices[i + 2];
			indices[i + 2] = t;
		}
	}
}

function faceNy(positions, i0, i1, i2) {
	const a = i0 * 3, b = i1 * 3, c = i2 * 3;
	const ax = positions[b] - positions[a];
	const az = positions[b + 2] - positions[a + 2];
	const bx = positions[c] - positions[a];
	const bz = positions[c + 2] - positions[a + 2];
	return az * bx - ax * bz;
}

function finishGeo(THREE, positions, uvs, flows, falls, indices) {
	const normals = new Float32Array(positions.length);
	for (let i = 0; i < indices.length; i += 3) {
		const ia = indices[i] * 3, ib = indices[i + 1] * 3, ic = indices[i + 2] * 3;
		const ax = positions[ib] - positions[ia];
		const ay = positions[ib + 1] - positions[ia + 1];
		const az = positions[ib + 2] - positions[ia + 2];
		const bx = positions[ic] - positions[ia];
		const by = positions[ic + 1] - positions[ia + 1];
		const bz = positions[ic + 2] - positions[ia + 2];
		const nx = ay * bz - az * by;
		const ny = az * bx - ax * bz;
		const nz = ax * by - ay * bx;
		normals[ia] += nx; normals[ia + 1] += ny; normals[ia + 2] += nz;
		normals[ib] += nx; normals[ib + 1] += ny; normals[ib + 2] += nz;
		normals[ic] += nx; normals[ic + 1] += ny; normals[ic + 2] += nz;
	}
	for (let i = 0; i < normals.length; i += 3) {
		const l = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
		if (l < 1e-8) { normals[i] = 0; normals[i + 1] = 1; normals[i + 2] = 0; }
		else { normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l; }
	}
	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
	geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
	geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
	geo.setAttribute('aFlow', new THREE.Float32BufferAttribute(flows, 2));
	geo.setAttribute('aFall', new THREE.Float32BufferAttribute(falls, 1));
	geo.setIndex(indices);
	geo.computeBoundingSphere();
	return geo;
}

const GL_NOISE = [
	'float hash12(vec2 p) {',
	'	vec3 p3 = fract(vec3(p.xyx) * 0.1031);',
	'	p3 += dot(p3, p3.yzx + 33.33);',
	'	return fract((p3.x + p3.y) * p3.z);',
	'}',
	'float vnoise(vec2 p) {',
	'	vec2 i = floor(p);',
	'	vec2 f = fract(p);',
	'	vec2 u = f * f * (3.0 - 2.0 * f);',
	'	float a = hash12(i);',
	'	float b = hash12(i + vec2(1.0, 0.0));',
	'	float c = hash12(i + vec2(0.0, 1.0));',
	'	float d = hash12(i + vec2(1.0, 1.0));',
	'	return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);',
	'}',
	'vec3 gnoise(vec2 p) {',
	'	vec2 i = floor(p);',
	'	vec2 f = fract(p);',
	'	vec2 u = f * f * (3.0 - 2.0 * f);',
	'	vec2 du = 6.0 * f * (1.0 - f);',
	'	float a = hash12(i);',
	'	float b = hash12(i + vec2(1.0, 0.0));',
	'	float c = hash12(i + vec2(0.0, 1.0));',
	'	float d = hash12(i + vec2(1.0, 1.0));',
	'	float n = mix(mix(a, b, u.x), mix(c, d, u.x), u.y);',
	'	float dx = mix(b - a, d - c, u.y) * du.x;',
	'	float dy = mix(c - a, d - b, u.x) * du.y;',
	'	return vec3(n, dx, dy);',
	'}'
].join('\n');

const GL_PEBBLE = [
	'vec4 pebbleAt(vec2 p) {',
	'	vec2 i = floor(p);',
	'	vec2 f = fract(p);',
	'	float md = 8.0;',
	'	vec2 off = vec2(0.0);',
	'	vec2 id = i;',
	'	for (int y = -1; y <= 1; y++) {',
	'		for (int x = -1; x <= 1; x++) {',
	'			vec2 g = vec2(float(x), float(y));',
	'			vec2 o = vec2(hash12(i + g), hash12(i + g + 19.1));',
	'			vec2 d = g + o - f;',
	'			float dist = length(d);',
	'			if (dist < md) { md = dist; off = d; id = i + g; }',
	'		}',
	'	}',
	'	float h1 = hash12(id);',
	'	float h2 = hash12(id + 4.2);',
	'	return vec4(md, h1, off.x * (0.55 + 0.7 * h2), off.y * (0.55 + 0.7 * h1));',
	'}'
].join('\n');

const GL_RIPPLE = [
	'vec3 waveLayer(vec2 p, vec2 dir, float along, float freq, float amp, float speed, float t) {',
	'	vec2 side = vec2(-dir.y, dir.x);',
	'	vec2 q = vec2(dot(p, dir) * along, dot(p, side)) * freq;',
	'	q.x += t * speed;',
	'	vec3 g = gnoise(q);',
	'	float h = (g.x - 0.5) * 2.0 * amp;',
	'	vec2 gh = g.yz * (2.0 * amp * freq);',
	'	vec2 slope = dir * (along * gh.x) + side * gh.y;',
	'	return vec3(h, slope);',
	'}',
	'vec3 rip(vec2 p, vec2 flow, float t) {',
	'	float spd = length(flow);',
	'	vec2 f = spd > 1e-3 ? flow / spd : vec2(0.0, -1.0);',
	'	spd = clamp(spd, 0.28, 2.05);',
	'	vec2 side = vec2(-f.y, f.x);',
	'	vec2 w1 = vec2(',
	'		vnoise(p * 0.09 + vec2(t * 0.03, 1.7)),',
	'		vnoise(p * 0.09 + vec2(4.1, -t * 0.027))',
	'	) - 0.5;',
	'	vec2 w2 = vec2(',
	'		vnoise(p * 0.22 + f * (t * 0.06) + 2.3),',
	'		vnoise(p * 0.19 + side * (t * 0.05) + 8.6)',
	'	) - 0.5;',
	'	vec2 q = p + w1 * 3.6 + w2 * 1.35 - f * t * (0.22 + 0.5 * spd);',
	'	float calm = 1.0 - smoothstep(0.34, 1.1, spd);',
	'	float amp = mix(1.2, 0.38, calm);',
	'	float stretch = mix(0.72, 0.3, smoothstep(0.4, 1.4, spd));',
	'	vec3 h = waveLayer(q, normalize(f + vec2(0.16, -0.05)), stretch, 0.36, 0.12 * amp, 0.26, t);',
	'	h += waveLayer(q + 13.0, normalize(side * 0.8 + f * 0.22), 0.88, 0.8, 0.058 * amp, -0.15, t);',
	'	h += waveLayer(q - f * (t * 0.12), normalize(f * 0.32 + vec2(-0.48, 0.24)), stretch * 0.84, 1.35, 0.032 * amp, 0.55, t);',
	'	#ifndef QUALITY_LOW',
	'		h += waveLayer(q + w2 * 2.0, normalize(side + f * 0.1), 0.52, 2.15, 0.015 * amp, 0.9, t);',
	'		h += waveLayer(q + 21.0, normalize(f + side * 0.4), 0.4, 1.72, 0.018 * amp, 0.4, t);',
	'	#endif',
	'	return h;',
	'}',
	'float cascMask(vec2 casc0, vec2 casc1, float z) {',
	'	float m0 = 1.0 - smoothstep(0.05, casc0.y * 1.4, abs(z - casc0.x));',
	'	float m1 = 1.0 - smoothstep(0.05, casc1.y * 1.4, abs(z - casc1.x));',
	'	return clamp(max(m0, m1), 0.0, 1.0);',
	'}',
	'float sparkle(vec2 p, float t) {',
	'	vec2 ip = floor(p);',
	'	vec2 fp = fract(p);',
	'	float m = 0.0;',
	'	for (int j = -1; j <= 1; j++) {',
	'		for (int i = -1; i <= 1; i++) {',
	'			vec2 g = vec2(float(i), float(j));',
	'			vec2 id = ip + g;',
	'			float h = hash12(id);',
	'			float sz = hash12(id + 5.5);',
	'			vec2 o = vec2(hash12(id + vec2(2.3, 1.1)), hash12(id + vec2(8.7, 4.2)));',
	'			vec2 d = g + o - fp;',
	'			float r2 = dot(d, d);',
	'			float tw = sin(t * (5.5 + h * 17.0) + h * 43.0) * 0.5 + 0.5;',
	'			tw = tw * tw * tw;',
	'			float rad = mix(78.0, 18.0, sz * sz);',
	'			float body = exp(-r2 * rad);',
	'			float ang = atan(d.y, d.x);',
	'			float star = pow(abs(sin(ang * 2.0)), 16.0) * exp(-r2 * rad * 0.36);',
	'			m += (body * 0.7 + star) * tw * smoothstep(0.58, 0.9, h) * mix(0.6, 1.35, sz);',
	'		}',
	'	}',
	'	return m;',
	'}'
].join('\n');

const BED_VERT = [
	'varying vec3 vWorld;',
	'varying vec3 vGeoN;',
	'varying float vAcross;',
	'#include <fog_pars_vertex>',
	'void main() {',
	'	vec4 world = modelMatrix * vec4(position, 1.0);',
	'	vWorld = world.xyz;',
	'	vGeoN = normalize(mat3(modelMatrix) * normal);',
	'	vAcross = uv.x;',
	'	vec4 mvPosition = viewMatrix * world;',
	'	gl_Position = projectionMatrix * mvPosition;',
	'	#include <fog_vertex>',
	'}'
].join('\n');

const BED_FRAG = [
	'uniform vec3 uSun;',
	'uniform float uLap;',
	'uniform vec3 uSand;',
	'uniform vec3 uStone;',
	'uniform vec3 uMoss;',
	'uniform vec3 uMossB;',
	'uniform vec3 uEarth;',
	'varying vec3 vWorld;',
	'varying vec3 vGeoN;',
	'varying float vAcross;',
	'#include <fog_pars_fragment>',
	GL_NOISE,
	GL_PEBBLE,
	'void main() {',
	'	float across = abs(vAcross);',
	'	vec2 pw = (vWorld.xz + vec2(0.0, uLap));',
	'	pw += (vec2(vnoise(pw * 0.29), vnoise(pw * 0.29 + 8.0)) - 0.5) * 0.85;',
	'	vec4 peb = pebbleAt(pw * 8.0);',
	'	vec4 peb2 = pebbleAt(pw * 4.2 + 17.0);',
	'	vec3 stone = mix(uSand, uStone, peb.y);',
	'	stone = mix(stone, mix(uSand, uStone, peb2.y), 0.32);',
	'	float rim = smoothstep(0.05, 0.34, peb.x);',
	'	stone *= mix(0.78, 1.0, rim);',
	'	vec3 N = normalize(vec3(-peb.z * 0.9, 1.15, -peb.w * 0.9) + vGeoN * 0.12);',
	'	float n = vnoise((vWorld.xz + vec2(0.0, uLap)) * 0.55);',
	'	float n2 = vnoise((vWorld.xz + vec2(0.0, uLap)) * 1.8 + 4.0);',
	'	vec3 moss = mix(uMoss, uMossB, n);',
	'	float earth = smoothstep(0.45, 0.8, n2) * 0.4 + (1.0 - clamp(vGeoN.y, 0.0, 1.0)) * 0.35;',
	'	moss = mix(moss, uEarth, clamp(earth, 0.0, 1.0));',
	'	float wet = clamp(1.25 - across, 0.0, 1.0);',
	'	moss = mix(moss, moss * vec3(0.42, 0.52, 0.4), wet * 0.72);',
	'	float mossAmt = smoothstep(0.42, 1.2, across);',
	'	vec3 col = mix(stone, moss, mossAmt);',
	'	float bury = smoothstep(0.85, 1.55, across);',
	'	col = mix(col * vec3(0.72, 0.82, 0.74), col, bury);',
	'	float wrap = dot(N, normalize(uSun)) * 0.5 + 0.5;',
	'	vec3 sky = vec3(0.5, 0.62, 0.55);',
	'	vec3 ground = vec3(0.1, 0.09, 0.06);',
	'	vec3 sunLit = vec3(1.0, 0.769, 0.541);',
	'	col *= mix(ground, sky, N.y * 0.5 + 0.5) * 0.92 + sunLit * wrap * 0.42;',
	'	gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);',
	'	#include <tonemapping_fragment>',
	'	#include <colorspace_fragment>',
	'	#include <fog_fragment>',
	'}'
].join('\n');

const ROCK_VERT = [
	'attribute float aWater;',
	'attribute float aMoss;',
	'varying vec3 vWorld;',
	'varying vec3 vShadeN;',
	'varying float vWater;',
	'varying float vMoss;',
	'varying float vLocalY;',
	'varying vec3 vTint;',
	'#include <fog_pars_vertex>',
	'void main() {',
	'	vec3 pos = position;',
	'	vec3 nrm = normal;',
	'	vec3 radial = normalize(position);',
	'	#ifdef USE_INSTANCING',
	'		mat3 im = mat3(instanceMatrix);',
	'		pos = (instanceMatrix * vec4(position, 1.0)).xyz;',
	'		vec3 s2 = vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2]));',
	'		nrm = im * (nrm / s2);',
	'		radial = im * (radial / s2);',
	'	#endif',
	'	vec4 world = modelMatrix * vec4(pos, 1.0);',
	'	vWorld = world.xyz;',
	'	mat3 rot = mat3(modelMatrix);',
	'	vec3 geoN = normalize(rot * nrm);',
	'	vec3 radN = normalize(rot * radial);',
	'	vShadeN = normalize(mix(geoN, radN, 0.82));',
	'	vWater = aWater;',
	'	vMoss = aMoss;',
	'	vLocalY = position.y;',
	'	#ifdef USE_INSTANCING_COLOR',
	'		vTint = instanceColor;',
	'	#else',
	'		vTint = vec3(1.0);',
	'	#endif',
	'	vec4 mvPosition = viewMatrix * world;',
	'	gl_Position = projectionMatrix * mvPosition;',
	'	#include <fog_vertex>',
	'}'
].join('\n');

const ROCK_FRAG = [
	'uniform vec3 uSun;',
	'uniform vec3 uWet;',
	'uniform vec3 uDry;',
	'uniform vec3 uMoss;',
	'uniform vec3 uMossLit;',
	'uniform vec3 uSunColor;',
	'varying vec3 vWorld;',
	'varying vec3 vShadeN;',
	'varying float vWater;',
	'varying float vMoss;',
	'varying float vLocalY;',
	'varying vec3 vTint;',
	'#include <fog_pars_fragment>',
	GL_NOISE,
	'void main() {',
	'	vec3 N = normalize(vShadeN);',
	'	vec3 V = normalize(cameraPosition - vWorld);',
	'	vec3 L = normalize(uSun);',
	'	float h = vWorld.y - vWater;',
	'	float up = clamp(N.y, 0.0, 1.0);',
	'	float above = smoothstep(0.0, 0.06, h);',
	'	float band = exp(-abs(h) * 9.0);',
	'	float below = 1.0 - smoothstep(-0.03, 0.045, h);',
	'	float localTop = smoothstep(-0.04, 0.22, vLocalY);',
	'	float moss = above * mix(0.74, 1.0, clamp(localTop * 0.55 + up * 0.75, 0.0, 1.0));',
	'	moss *= mix(0.32, 1.0, clamp(vMoss, 0.0, 1.0));',
	'	float blot = vnoise(vWorld.xz * 1.7 + vec2(vWorld.y, 2.0));',
	'	moss *= mix(0.88, 1.0, blot);',
	'	moss *= 1.0 - band * 0.82;',
	'	moss = clamp(moss, 0.0, 1.0);',
	'	vec3 stone = mix(uDry, uWet, clamp(below * 0.95 + band * 0.85, 0.0, 1.0));',
	'	vec3 mossCol = mix(uMoss, uMossLit, blot * (0.4 + 0.6 * up));',
	'	mossCol *= mix(vec3(1.0), vTint, 0.8);',
	'	vec3 col = mix(stone, mossCol, moss);',
	'	float grit = vnoise(vWorld.xz * 10.0 + vWorld.y * 6.0);',
	'	col *= 0.94 + 0.08 * grit;',
	'	float wrap = dot(N, L) * 0.5 + 0.5;',
	'	vec3 ambient = mix(vec3(0.24, 0.28, 0.18), vec3(0.66, 0.78, 0.58), up);',
	'	col = col * ambient + col * uSunColor * wrap * 0.36;',
	'	float spec = pow(clamp(dot(reflect(-L, N), V), 0.0, 1.0), 48.0) * clamp(band + below * 0.65, 0.0, 1.0);',
	'	col += uSunColor * spec * 0.2;',
	'	gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);',
	'	#include <tonemapping_fragment>',
	'	#include <colorspace_fragment>',
	'	#include <fog_fragment>',
	'}'
].join('\n');

const WATER_VERT = [
	'uniform float uTime;',
	'uniform float uLap;',
	'varying vec3 vLocal;',
	'uniform float uMode;',
	'uniform vec4 uCasc[2];',
	'attribute vec2 aFlow;',
	'attribute float aFall;',
	'varying vec3 vWorld;',
	'varying vec3 vGeoN;',
	'varying vec2 vFlow;',
	'varying float vAcross;',
	'varying float vFall;',
	'#include <fog_pars_vertex>',
	GL_NOISE,
	GL_RIPPLE,
	'void main() {',
	'	vec4 world = modelMatrix * vec4(position, 1.0);',
	'	vec3 geoN = normalize(mat3(modelMatrix) * normal);',
	'	if (uMode < 0.5) {',
	'		vec3 h = rip(world.xz + vec2(0.0, uLap), aFlow, uTime);',
	'		float damp = 1.0 - smoothstep(0.55, 0.92, abs(uv.x));',
	'		float cm = cascMask(uCasc[0].xy, uCasc[1].xy, position.z);',
	'		world.y += h.x * damp * (1.0 - cm * 0.82);',
	'	} else {',
	'		float n = vnoise(vec2(uv.x * 28.0, aFall * 1.6 - uTime * 4.5));',
	'		world.xyz += geoN * (n - 0.5) * 0.012;',
	'	}',
	'	vWorld = world.xyz;',
	'	vLocal = position;',
	'	vGeoN = geoN;',
	'	vFlow = aFlow;',
	'	vAcross = uv.x;',
	'	vFall = aFall;',
	'	vec4 mvPosition = viewMatrix * world;',
	'	gl_Position = projectionMatrix * mvPosition;',
	'	#include <fog_vertex>',
	'}'
].join('\n');

const WATER_FRAG = [
	'uniform float uTime;',
	'uniform float uLap;',
	'varying vec3 vLocal;',
	'uniform float uMode;',
	'uniform vec3 uSun;',
	'uniform vec4 uCasc[2];',
	'uniform vec4 uRocks[32];',
	'uniform vec3 uDeep;',
	'uniform vec3 uShallow;',
	'uniform vec3 uBed;',
	'uniform vec3 uFoam;',
	'uniform vec3 uSunColor;',
	'uniform vec3 uHorizon;',
	'uniform vec3 uCanopy;',
	'uniform vec3 uTree;',
	'varying vec3 vWorld;',
	'varying vec3 vGeoN;',
	'varying vec2 vFlow;',
	'varying float vAcross;',
	'varying float vFall;',
	'#include <fog_pars_fragment>',
	GL_NOISE,
	GL_RIPPLE,
	'vec3 rockFX(vec2 dir) {',
	'	float foam = 0.0;',
	'	float wake = 0.0;',
	'	float push = 0.0;',
	'	vec2 p = vLocal.xz;',
	'	vec2 side = vec2(-dir.y, dir.x);',
	'	for (int i = 0; i < 32; i++) {',
	'		vec4 rk = uRocks[i];',
	'		float live = step(0.07, rk.z);',
	'		vec2 d = p - rk.xy;',
	'		if (rk.z < 0.07 || abs(d.x) > 2.2 || abs(d.y) > 2.2) continue;',
	'		float along = dot(d, dir);',
	'		float lat = dot(d, side);',
	'		float dist = length(d);',
	'		float ang = atan(d.y, d.x);',
	'		float gap = hash12(vec2(floor(ang * 3.4 + 1.7), float(i) + 1.3));',
	'		float gap2 = hash12(vec2(floor(ang * 7.5), float(i) * 2.2 + 5.0));',
	'		float open = smoothstep(0.22, 0.55, gap * 0.62 + gap2 * 0.38);',
	'		float rad = rk.z * (0.9 + 0.16 * gap);',
	'		float thin = 1.0 - smoothstep(0.01, 0.045, abs(dist - rad));',
	'		thin *= open;',
	'		float vArm = abs(lat) - max(along, 0.0) * 0.4;',
	'		float v = exp(-vArm * vArm / (0.004 + rk.z * 0.012));',
	'		v *= smoothstep(0.04, 0.28, along);',
	'		v *= exp(-max(along, 0.0) / (rk.z * 3.1 + 0.35));',
	'		v *= smoothstep(rk.z * 0.72, rk.z * 1.2, dist);',
	'		wake = max(wake, v * live);',
	'		push += v * sign(lat + 0.0001) * live;',
	'		foam = max(foam, thin * live);',
	'	}',
	'	return vec3(foam, wake, push);',
	'}',
	'float lipFoot(vec4 c) {',
	'	float lipZ = c.x + c.y * 0.15;',
	'	float footZ = c.x - c.y * 0.2;',
	'	float lip = 1.0 - smoothstep(0.04, 0.2, abs(vLocal.z - lipZ));',
	'	float down = footZ - vLocal.z;',
	'	float foot = smoothstep(-0.06, 0.4, down) * (1.0 - smoothstep(0.45, c.z, down));',
	'	return lip * 0.18 + foot * foot * 0.95;',
	'}',
	'void main() {',
	'	vec3 Ng = normalize(vGeoN);',
	'	vec3 V = normalize(cameraPosition - vWorld);',
	'	vec3 L = normalize(uSun);',
	'	vec3 col;',
	'	float alpha;',
	'	if (uMode < 0.5) {',
	'		float spd = length(vFlow);',
	'		vec2 f = spd > 1e-3 ? vFlow / spd : vec2(0.0, -1.0);',
	'		vec2 side = vec2(-f.y, f.x);',
	'		vec2 p = vWorld.xz + vec2(0.0, uLap);',
	'		vec3 hg = rip(p, vFlow, uTime);',
	'		float hx = hg.y;',
	'		float hz = hg.z;',
	'		float shore = 1.0 - smoothstep(0.55, 0.92, abs(vAcross));',
	'		vec3 N = normalize(Ng + vec3(-hx, 0.0, -hz) * (5.5 * shore));',
	'		vec2 wq = p + (vec2(vnoise(p * 0.21), vnoise(p * 0.21 + 5.2)) - 0.5) * 0.7;',
	'		float fa = vnoise(vec2(dot(wq, f) * 0.72 - uTime * (0.4 + 0.35 * spd), dot(wq, side) * 3.6));',
	'		float fb = vnoise(vec2(dot(wq, f) * 1.55 - uTime * (0.85 + 0.4 * spd), dot(wq, side) * 7.2 + 2.4));',
	'		float lines = (fa - 0.5) * 0.65 + (fb - 0.5);',
	'		N = normalize(N + vec3(side.x, 0.04, side.y) * lines * 0.32 * shore);',
	'		vec3 fx = rockFX(f);',
	'		N = normalize(N + vec3(side.x, 0.12, side.y) * fx.z * 0.55 + vec3(f.x, 0.05, f.y) * fx.y * 0.18);',
	'		float ndv = clamp(dot(N, V), 0.0, 1.0);',
	'		float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);',
	'		float across = abs(vAcross);',
	'		float deep = pow(1.0 - smoothstep(0.0, 0.96, across), 1.05);',
	'		float bedN = vnoise(p * 0.85 + 2.0);',
	'		vec3 bedCol = mix(uBed * 0.72, uBed, bedN);',
	'		vec3 teal = mix(uShallow, uDeep, deep);',
	'		float clarity = mix(0.22, 0.86, smoothstep(0.0, 0.82, deep));',
	'		vec3 body = mix(bedCol, teal, clarity);',
	'		body *= 0.84 + 0.16 * clamp(N.y, 0.0, 1.0);',
	'		body *= 1.0 + lines * 0.075 * shore;',
	'		vec3 R = reflect(-V, N);',
	'		float elev = R.y;',
	'		vec3 sky = mix(uTree, uHorizon, smoothstep(-0.15, 0.42, elev));',
	'		sky = mix(sky, uCanopy, smoothstep(0.18, 0.85, elev) * 0.7);',
	'		float sunN = clamp(dot(normalize(R), L), 0.0, 1.0);',
	'		sky = mix(sky, uSunColor, pow(sunN, 2.4) * 0.55);',
	'		float canopy = vnoise(R.xz * 1.6 + vec2(R.y, 0.3));',
	'		sky = mix(sky, uTree, smoothstep(0.48, 0.86, canopy) * smoothstep(0.0, 0.45, elev) * 0.4);',
	'		float reflAmt = fres * mix(0.78, 0.2, 1.0 - deep);',
	'		col = mix(body, sky, reflAmt);',
	'		vec2 adv = p - f * uTime * (0.18 + 0.4 * clamp(spd, 0.0, 2.0));',
	'		vec2 sp = vec2(dot(adv, f) * 5.8, dot(adv, side) * 8.6);',
	'		float glint = sparkle(sp, uTime);',
	'		float lane = abs(vAcross - clamp(L.x * 0.55, -0.35, 0.35));',
	'		float path = 1.0 - smoothstep(0.05, 0.72, lane);',
	'		float crest = smoothstep(-0.01, 0.04, hg.x);',
	'		float ripCatch = pow(sunN, 16.0);',
	'		float gather = path * pow(max(sunN, 0.0), 1.6) * mix(0.22, 1.0, crest) + ripCatch * path;',
	'		vec3 glintCol = mix(uSunColor, vec3(1.0, 0.96, 0.88), 0.45);',
	'		float laceN = vnoise(vec2(dot(p, f) * 6.5 - uTime * 1.25, vAcross * 28.0));',
	'		float laceN2 = vnoise(vec2(dot(p, f) * 12.0 - uTime * 1.7, vAcross * 44.0 + 3.0));',
	'		float edge = smoothstep(0.9, 0.96, across) * (1.0 - smoothstep(0.985, 1.04, across));',
	'		float lace = edge * smoothstep(0.7, 0.9, laceN) * smoothstep(0.66, 0.88, laceN2);',
	'		float pour = 1.0 - smoothstep(0.22, 0.68, abs(vAcross));',
	'		float foot = max(lipFoot(uCasc[0]), lipFoot(uCasc[1])) * pour;',
	'		float foam = fx.x;',
	'		foam = max(foam, lace);',
	'		foam *= 0.7 + 0.3 * vnoise(p * 1.8 - f * uTime * 1.3);',
	'		col += vec3(0.72, 0.84, 0.8) * fx.y * 0.16 * (1.0 - foot);',
	'		col += glintCol * glint * gather * 2.35 * (1.0 - clamp(foam + foot, 0.0, 1.0));',
	'		col += uSunColor * pow(sunN, 28.0) * path * 0.22 * (1.0 - foam);',
	'		col = mix(col, uFoam, clamp(foam * 0.36 + foot * 0.72, 0.0, 0.88));',
	'		alpha = mix(0.34, 0.8, smoothstep(0.0, 0.78, deep));',
	'		alpha += fres * 0.1 * deep;',
	'		float edgeFade = 1.0 - smoothstep(0.78, 1.0, across); alpha *= edgeFade; alpha = max(alpha, max(foam, foot * 0.85) * 0.5 * edgeFade);',
	'	} else {',
	'		vec3 N = Ng;',
	'		if (dot(N, V) < 0.0) N = -N;',
	'		float s1 = vnoise(vec2(vAcross * 16.0, vFall * 1.4 - uTime * 3.4));',
	'		float s2 = vnoise(vec2(vAcross * 34.0 + 2.2, vFall * 2.1 - uTime * 5.4));',
	'		float streak = smoothstep(0.46, 0.78, s1);',
	'		streak = max(streak * 0.85, smoothstep(0.64, 0.9, s2));',
	'		vec3 clearCol = mix(uDeep, uShallow, 0.7);',
	'		col = mix(clearCol, vec3(0.84, 0.93, 0.9), 0.48 + streak * 0.28);',
	'		float lip = 1.0 - smoothstep(0.0, 0.22, vFall);',
	'		float foot = smoothstep(0.55, 0.9, vFall);',
	'		float foamN = vnoise(vec2(vAcross * 4.5 + uTime * 0.15, vFall * 5.0 - uTime * 0.8));',
	'		float fan = foot * (0.62 + 0.38 * smoothstep(0.28, 0.75, foamN));',
	'		fan *= 1.0 - smoothstep(0.2, 1.0, abs(vAcross)) * 0.25;',
	'		col = mix(col, uFoam, clamp(lip * 0.35 + streak * 0.18 + fan * 0.8, 0.0, 0.9));',
	'		float wrap = dot(N, L) * 0.5 + 0.5;',
	'		col *= 0.84 + 0.32 * wrap;',
	'		alpha = 0.58 + streak * 0.2 + lip * 0.12 + fan * 0.32;',
	'		alpha *= 1.0 - smoothstep(0.84, 1.05, abs(vAcross));',
	'	}',
	'	gl_FragColor = vec4(max(col, vec3(0.0)), clamp(alpha, 0.0, 1.0));',
	'	#include <tonemapping_fragment>',
	'	#include <colorspace_fragment>',
	'	#include <fog_fragment>',
	'}'
].join('\n');
