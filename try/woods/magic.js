// Fireflies, dust, and hoof-trail sparkles. Positions come from seed and time
// only. The unicorn faces -Z, so a spark born `age` seconds ago sits at
// currentPosition + (0, 0, speed * age), behind the body. No history buffer.

const vertexShader = `
uniform float uTime;
uniform float uSpeed;
uniform float uSeed;
uniform float uArea;
uniform float uPixelRatio;
uniform float uSize;
uniform float uGlow;
uniform vec3 uUnicorn;
uniform float uFireflies;
uniform float uDust;
uniform float uTrail;

varying float vKind;
varying float vAlpha;
varying vec3 vColor;
varying float vSpin;

float hash11(float p) {
	vec3 k = fract(vec3(p) * vec3(0.1031, 0.11369, 0.13787));
	k += dot(k, k.yzx + 19.19);
	return fract((k.x + k.y) * k.z);
}

float wrapSpan(float value, float span) {
	float halfSpan = span * 0.5;
	return mod(value + halfSpan, span) - halfSpan;
}

void main() {
	float id = float(gl_VertexID);
	float n = id + 1.0 + uSeed * 17.13;
	float h1 = hash11(n + 1.11);
	float h2 = hash11(n + 2.37);
	float h3 = hash11(n + 4.91);
	float h4 = hash11(n + 7.63);
	float h5 = hash11(n + 11.17);
	float h6 = hash11(n + 15.83);
	float h7 = hash11(n + 19.41);
	float h8 = hash11(n + 23.29);

	vec3 pos = vec3(0.0);
	float css = 4.0;
	float alpha = 0.0;
	vec3 tint = vec3(1.0, 0.86, 0.36);
	float kind = 0.0;
	float spin = 0.0;
	float spd = max(uSpeed, 0.0);

	if (id < uFireflies) {
		kind = 0.0;
		float t1 = uTime * (0.15 + h4 * 0.16);
		float t2 = uTime * (0.06 + h6 * 0.07);
		float ox = sin(t1 + h1 * 6.2831853) * (0.85 + h5 * 1.35);
		ox += sin(t2 + h2 * 6.2831853) * 0.55;
		float oz = cos(t1 * 0.87 + h2 * 6.2831853) * (0.8 + h4 * 1.25);
		oz += cos(t2 * 1.19 + h5 * 6.2831853) * 0.48;
		float yBase = mix(0.75, 2.05, h3);
		float yAmp = 0.16 + h6 * 0.22;
		float lift = yBase + sin(uTime * (0.19 + h2 * 0.22) + h8 * 6.2831853) * yAmp;
		lift = clamp(lift, 0.3, 2.5);
		float worldX = (h1 - 0.5) * uArea + ox;
		float worldZ = (h2 - 0.5) * uArea + oz;
		float relX = wrapSpan(worldX - uUnicorn.x, uArea);
		float relZ = wrapSpan(worldZ - uUnicorn.z, uArea);
		pos = vec3(uUnicorn.x + relX, uUnicorn.y + lift, uUnicorn.z + relZ);
		float dist = length(vec2(relX, relZ));
		float edge = 1.0 - smoothstep(uArea * 0.22, uArea * 0.40, dist);
		float wave = 0.5 + 0.5 * sin(uTime * (0.42 + h4 * 1.05) + h8 * 6.2831853);
		float breath = wave * wave * (3.0 - 2.0 * wave);
		alpha = (0.24 + 0.70 * breath) * edge;
		tint = mix(vec3(1.0, 0.74, 0.22), vec3(0.58, 0.96, 0.34), h5);
		css = mix(13.0, 18.0, h7) * (0.88 + 0.12 * breath);
	} else if (id < uFireflies + uDust) {
		kind = 1.0;
		float driftX = sin(uTime * (0.045 + h3 * 0.04) + h1 * 6.2831853) * (0.2 + h4 * 0.45);
		float driftZ = cos(uTime * (0.038 + h4 * 0.035) + h2 * 6.2831853) * (0.2 + h5 * 0.4);
		float lift = mix(0.2, 3.05, h3);
		lift += sin(uTime * (0.07 + h6 * 0.06) + h8 * 6.2831853) * 0.16;
		lift = clamp(lift, 0.08, 3.3);
		float worldX = (h1 - 0.5) * uArea + driftX;
		float worldZ = (h2 - 0.5) * uArea + driftZ;
		float relX = wrapSpan(worldX - uUnicorn.x, uArea);
		float relZ = wrapSpan(worldZ - uUnicorn.z, uArea);
		pos = vec3(uUnicorn.x + relX, uUnicorn.y + lift, uUnicorn.z + relZ);
		float dist = length(vec2(relX, relZ));
		float edge = 1.0 - smoothstep(uArea * 0.24, uArea * 0.42, dist);
		float twinkle = 0.7 + 0.3 * sin(uTime * (0.25 + h7 * 0.45) + h1 * 6.2831853);
		alpha = twinkle * edge * mix(0.07, 0.16, h8);
		tint = mix(vec3(0.46, 0.50, 0.36), vec3(0.58, 0.55, 0.42), h5);
		css = mix(1.7, 3.0, h6);
	} else {
		kind = 2.0;
		float life = 1.2;
		float trailIndex = id - uFireflies - uDust;
		float stagger = (trailIndex + h1) / uTrail * life;
		float age = mod(uTime + stagger, life);
		float birthTime = uTime - age;
		float hoofPick = floor(h2 * 4.0);
		float right = step(0.5, mod(hoofPick, 2.0));
		float front = 1.0 - step(2.0, hoofPick);
		float side = mix(-0.2, 0.2, right);
		float zBase = mix(0.48, -0.4, front);
		float phaseOff = mix(0.0, 0.5, right) + mix(0.15, 0.0, front);
		float gallop = birthTime * (0.35 + spd * 0.19);
		float stride = sin((gallop + phaseOff) * 6.2831853);
		float raised = max(sin((gallop + phaseOff) * 6.2831853), 0.0);
		float hoofX = side;
		float hoofY = 0.04 + raised * 0.18;
		float hoofZ = zBase + stride * 0.12 + 0.12;
		float along = h3;
		float sway = sin(birthTime * 1.35 + along * 4.5 + uSeed) * (0.04 + along * 0.16);
		float tailX = sway;
		float tailY = mix(1.18, 0.4, along);
		float tailZ = mix(0.58, 1.4, along);
		float fromTail = step(0.62, h4);
		float bx = mix(hoofX, tailX, fromTail);
		float by = mix(hoofY, tailY, fromTail);
		float bz = mix(hoofZ, tailZ, fromTail);
		float riseRate = mix(0.5 + h5 * 0.65, 0.22 + h5 * 0.32, fromTail);
		float sideRate = mix(0.28, 0.62, fromTail);
		pos.x = uUnicorn.x + bx + (h6 - 0.5) * sideRate * age;
		pos.y = uUnicorn.y + by + riseRate * age;
		pos.z = uUnicorn.z + bz + spd * age + age * 0.08;
		float fadeIn = smoothstep(0.0, 0.08, age);
		float fadeOut = 1.0 - smoothstep(0.48, 1.2, age);
		float emit = clamp(spd / 6.0, 0.0, 1.0);
		float show = step(h7, emit) * step(0.03, spd);
		float bright = clamp(spd / 2.0, 0.0, 1.0);
		float flicker = 0.84 + 0.16 * sin(uTime * (2.6 + h5 * 4.0) + h8 * 6.2831853);
		alpha = fadeIn * fadeOut * show * bright * flicker;
		tint = vec3(0.76, 0.52, 1.0);
		if (h8 >= 0.75) {
			tint = vec3(0.52, 0.76, 1.0);
		} else if (h8 >= 0.5) {
			tint = vec3(1.0, 0.78, 0.34);
		} else if (h8 >= 0.25) {
			tint = vec3(1.0, 0.46, 0.7);
		}
		css = mix(6.0, 10.5, h1) * (1.0 - 0.42 * age / life);
		spin = uTime * 0.65 + h8 * 6.2831853;
	}

	vec4 mvPosition = modelViewMatrix * vec4(pos + position, 1.0);
	gl_Position = projectionMatrix * mvPosition;

	float depth = max(-mvPosition.z, 0.35);
	float atten = clamp(12.0 / depth, 0.3, 1.0);
	float px = css * uSize * uPixelRatio * atten;
	gl_PointSize = clamp(px, 1.0, 40.0);

	float mist = exp(-max(depth - 5.0, 0.0) * 0.026);
	vKind = kind;
	vAlpha = alpha * mist * uGlow;
	vColor = tint;
	vSpin = spin;
}
`;

const fragmentShader = `
varying float vKind;
varying float vAlpha;
varying vec3 vColor;
varying float vSpin;

void main() {
	vec2 p = gl_PointCoord * 2.0 - 1.0;
	vec2 q = p;
	float glow = 0.0;

	if (vKind > 1.5) {
		float cs = cos(vSpin);
		float sn = sin(vSpin);
		q = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
		float r2 = dot(q, q);
		if (r2 > 1.0) discard;
		float r = sqrt(r2);
		float ang = atan(q.y, q.x);
		float lobes = abs(cos(ang * 2.0));
		float spike = lobes * lobes * lobes;
		float core = exp(-r2 * 11.0);
		float arm = spike * exp(-r2 * 2.15);
		float mask = 1.0 - smoothstep(0.78, 1.0, r);
		glow = clamp(core + arm, 0.0, 1.0) * mask;
	} else {
		float r2 = dot(q, q);
		if (r2 > 1.0) discard;
		float r = sqrt(r2);
		float spread = mix(3.2, 8.5, step(0.5, vKind));
		float body = exp(-r2 * spread);
		float mask = 1.0 - smoothstep(0.62, 1.0, r);
		glow = body * mask;
	}

	float a = glow * vAlpha;
	if (a < 0.004) discard;

	gl_FragColor = vec4(vColor, a);
	#include <colorspace_fragment>
}
`;

export function createMagic(THREE, opts) {
	const options = opts || {};
	const seed = options.seed === undefined ? 1 : options.seed;
	const areaIn = options.area === undefined ? 12 : options.area;
	const area = areaIn > 0.001 ? areaIn : 0.001;
	const quality = options.quality === undefined ? 'high' : options.quality;
	const pixelRatio = options.pixelRatio === undefined ? 1 : options.pixelRatio;
	const low = quality === 'low';

	const fireflyCount = 60;
	const dustCount = 120;
	const trailCount = 80;
	const count = fireflyCount + dustCount + trailCount;

	const uniforms = {
		uTime: { value: 0 },
		uSpeed: { value: 0 },
		uSeed: { value: seed },
		uArea: { value: area },
		uPixelRatio: { value: pixelRatio },
		uSize: { value: low ? 0.8 : 1 },
		uGlow: { value: low ? 0.9 : 1 },
		uUnicorn: { value: new THREE.Vector3() },
		uFireflies: { value: fireflyCount },
		uDust: { value: dustCount },
		uTrail: { value: trailCount }
	};

	const geometry = new THREE.BufferGeometry();
	const positions = new Float32Array(count * 3);
	geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));

	const material = new THREE.ShaderMaterial({
		uniforms: uniforms,
		vertexShader: vertexShader,
		fragmentShader: fragmentShader,
		transparent: true,
		depthTest: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		toneMapped: false,
		precision: 'highp'
	});

	const points = new THREE.Points(geometry, material);
	points.frustumCulled = false;
	points.renderOrder = 2;

	const group = new THREE.Group();
	group.add(points);

	function update(timeSeconds, unicornPosition, speed) {
		uniforms.uTime.value = timeSeconds;
		uniforms.uSpeed.value = speed;
		uniforms.uUnicorn.value.x = unicornPosition.x;
		uniforms.uUnicorn.value.y = unicornPosition.y;
		uniforms.uUnicorn.value.z = unicornPosition.z;
	}

	function dispose() {
		group.remove(points);
		geometry.dispose();
		material.dispose();
	}

	return { group: group, update: update, dispose: dispose };
}
