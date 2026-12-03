'use client';

import { VRM_EMOTIONS } from '@/lib/avatar/constants';
import type { TrackingHand, TrackingLandmark } from '@/lib/avatar/tracking/types';
import type { Avatar2dFaceTracking } from '@/lib/avatar2d/types';
import { type VRM, type VRMHumanBoneName, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { type GLTF, GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import {
	DEFAULT_VRM_IDLE_SETTINGS,
	VRM_IDLE_BONES,
	VRM_RELAXED_ARM_POSE,
	type VrmIdleBoneName,
	type VrmIdleRotation,
	type VrmIdleSettings,
	normalizeVrmIdleSettings,
	sampleVrmIdlePose,
} from './vrmIdle';
import { DEFAULT_VRM_SLIME_COLOR, type VrmDropObjectKind } from './vrmTriggerGraph';

const ARM_OCCLUSION_HOLD_SECONDS = 0.28;
const ARM_OCCLUSION_RELEASE_SECONDS = 0.32;

export interface VrmViewerOptions {
	canvas: HTMLCanvasElement;
	transparent?: boolean;
}

export interface VrmCameraTransform {
	position: { x: number; y: number; z: number };
	target: { x: number; y: number; z: number };
	zoom?: number;
}

export type VrmCameraPreset = 'face' | 'upperBody' | 'fullBody';

export interface VrmEmojiRainSettings {
	amount: number;
	radius: number;
	size: number;
	gravity: number;
	durationSeconds: number;
}
export interface VrmFallingEmote {
	text: string;
	imageUrl?: string;
}

export class VrmViewer {
	private scene: THREE.Scene;
	private camera: THREE.PerspectiveCamera;
	private renderer: THREE.WebGLRenderer;
	private controls: OrbitControls;
	private clock: THREE.Clock;

	private currentVrm: VRM | null = null;
	private faceTracking: Avatar2dFaceTracking | null = null;
	private poseTracking: TrackingLandmark[] | null = null;
	private poseWorldTracking: TrackingLandmark[] | null = null;
	private handTracking: TrackingHand[] | null = null;
	private handRestRotations = new Map<VRMHumanBoneName, THREE.Quaternion>();
	private smoothedHandRotations = new Map<VRMHumanBoneName, THREE.Quaternion>();
	private handTrackingLossSeconds: Record<'left' | 'right', number> = {
		left: Number.POSITIVE_INFINITY,
		right: Number.POSITIVE_INFINITY,
	};
	private handRestWorldRotations = new Map<'left' | 'right', THREE.Quaternion>();
	private handRestPalmBases = new Map<'left' | 'right', THREE.Matrix4>();
	private faceTrackingLookAtAutoUpdate: boolean | null = null;
	private faceTrackingEuler = new THREE.Euler(0, 0, 0, 'YXZ');
	private faceTrackingDelta = new THREE.Quaternion();
	private readonly handCameraRotation = new THREE.Quaternion();
	private readonly handWorldRotation = new THREE.Quaternion();
	private readonly handParentRotation = new THREE.Quaternion();
	private readonly handLocalRotation = new THREE.Quaternion();
	private readonly handBasisRotation = new THREE.Quaternion();
	private readonly handSourceBasisInverse = new THREE.Matrix4();
	private readonly handLiveBasisInverse = new THREE.Matrix4();
	private readonly handRestWorldMatrix = new THREE.Matrix4();
	private readonly handAvatarRestPalmBasis = new THREE.Matrix4();
	private readonly handAvatarPalmBasis = new THREE.Matrix4();
	private readonly handTargetBasis = new THREE.Matrix4();
	private readonly handCurrentWorldRotation = new THREE.Quaternion();
	private readonly handOrigin = new THREE.Vector3();
	private readonly handWidthAxis = new THREE.Vector3();
	private readonly handForwardAxis = new THREE.Vector3();
	private readonly handNormalAxis = new THREE.Vector3();
	private readonly handCameraDirection = new THREE.Vector3();
	private readonly fingerPreviousDirection = new THREE.Vector3();
	private readonly fingerBendAxis = new THREE.Vector3();
	private readonly armFromDirection = new THREE.Vector3();
	private readonly armToDirection = new THREE.Vector3();
	private readonly armTargetDirection = new THREE.Vector3();
	private readonly armTargetWorldDirection = new THREE.Vector3();
	private readonly armWorldDelta = new THREE.Quaternion();
	private readonly armParentRotation = new THREE.Quaternion();
	private readonly armLocalDelta = new THREE.Quaternion();
	private readonly armReleaseTarget = new THREE.Quaternion();
	private readonly armViewRotation = new THREE.Quaternion();
	private readonly smoothedArmDirections = Array.from({ length: 4 }, () => new THREE.Vector3());
	private readonly smoothedArmDirectionsInitialized = [false, false, false, false];
	private readonly armSegmentTrackingActive = [false, false, false, false];
	private readonly armTrackingLossSeconds = Array.from(
		{ length: 4 },
		() => Number.POSITIVE_INFINITY,
	);
	private readonly lastTrackedArmRotations = new Map<VRMHumanBoneName, THREE.Quaternion>();
	private animationFrameId: number | null = null;
	private isDisposed = false;
	private idleSettings: VrmIdleSettings = { ...DEFAULT_VRM_IDLE_SETTINGS };
	private idleRestRotations = new Map<VrmIdleBoneName, THREE.Quaternion>();
	private idleBlendWeight = 1;
	private idleBlendStartWeight = 1;
	private idleBlendTargetWeight = 1;
	private idleBlendStartTime = 0;
	private idleBlendDuration = DEFAULT_VRM_IDLE_SETTINGS.smoothSeconds;
	private idleEuler = new THREE.Euler();
	private idleDeltaQuaternion = new THREE.Quaternion();
	private idleTargetQuaternion = new THREE.Quaternion();

	// Micro-animación de respiración y parpadeo natural
	private nextBlinkTime = 0;
	private blinkDuration = 0.18;
	private isBlinking = false;
	private blinkStartTime = 0;

	private activeEmotion = 'neutral';
	private activeEmotionIntensity = 0;
	private spawnedObjects: Array<{
		mesh: THREE.Group;
		velocity: THREE.Vector3;
		spin: THREE.Vector3;
		hitBones: Set<VRMHumanBoneName>;
		restitution: number;
		mass: number;
		drag: number;
		collisionRadius: number;
		floorY: number;
		expiresAt: number;
	}> = [];
	private slimeActive = false;
	private slimeColor = DEFAULT_VRM_SLIME_COLOR;
	private slimeMesh: MarchingCubes | null = null;
	private slimeStartedAt = 0;
	private slimeLastSimulationTime = 0;
	private slimeLastMeshUpdate = 0;
	private slimeSimulationAccumulator = 0;
	private slimeEmissionTime = 0;
	private slimeDrops: Array<{
		position: THREE.Vector3;
		velocity: THREE.Vector3;
		acceleration: THREE.Vector3;
		radius: number;
		age: number;
	}> = [];
	private boneHitReactions = new Map<
		VRMHumanBoneName,
		{ startedAt: number; strength: number; axis: THREE.Vector3 }
	>();
	private bonePoseAngles = new Map<VRMHumanBoneName, number>();
	private boneScaleFactors = new Map<VRMHumanBoneName, number>();
	private boneRestScales = new Map<VRMHumanBoneName, THREE.Vector3>();
	private emojiSprites: Array<{
		sprite: THREE.Sprite;
		velocity: THREE.Vector3;
		gravity: number;
		expiresAt: number;
	}> = [];

	// Callbacks de estado
	private onModelLoadedCallbacks = new Set<(vrm: VRM) => void>();
	private onFpsCallbacks = new Set<(fps: number) => void>();
	private frameCount = 0;
	private lastFpsUpdateTime = 0;

	constructor({ canvas, transparent = true }: VrmViewerOptions) {
		this.scene = new THREE.Scene();

		// Cámara
		this.camera = new THREE.PerspectiveCamera(
			30,
			canvas.clientWidth / (canvas.clientHeight || 1),
			0.1,
			20.0,
		);
		this.camera.position.set(0, 1.35, 1.2);

		// Renderizador WebGL
		this.renderer = new THREE.WebGLRenderer({
			canvas,
			alpha: transparent,
			antialias: true,
			powerPreference: 'high-performance',
		});
		this.renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		this.renderer.outputColorSpace = THREE.SRGBColorSpace;

		// Iluminación de estudio optimizada para modelos VRM estilo anime
		const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
		this.scene.add(ambientLight);

		const mainLight = new THREE.DirectionalLight(0xffffff, 1.6);
		mainLight.position.set(1.0, 1.5, 1.5).normalize();
		this.scene.add(mainLight);

		const fillLight = new THREE.DirectionalLight(0xffe6f0, 0.8);
		fillLight.position.set(-1.0, 1.0, -1.0).normalize();
		this.scene.add(fillLight);

		// Controles de cámara
		this.controls = new OrbitControls(this.camera, canvas);
		this.controls.enableDamping = true;
		this.controls.dampingFactor = 0.05;
		this.controls.target.set(0, 1.25, 0);
		this.controls.minDistance = 0.4;
		this.controls.maxDistance = 3.5;
		this.controls.update();

		this.clock = new THREE.Clock();
		this.scheduleNextBlink();
		this.animate();
	}

	public onModelLoaded(callback: (vrm: VRM) => void): () => void {
		this.onModelLoadedCallbacks.add(callback);
		if (this.currentVrm) callback(this.currentVrm);
		return () => this.onModelLoadedCallbacks.delete(callback);
	}

	public onFpsUpdate(callback: (fps: number) => void): () => void {
		this.onFpsCallbacks.add(callback);
		return () => this.onFpsCallbacks.delete(callback);
	}

	public getIdleSettings(): VrmIdleSettings {
		return { ...this.idleSettings };
	}

	public setIdleSettings(settings: Partial<VrmIdleSettings>): void {
		const next = normalizeVrmIdleSettings(settings, this.idleSettings);
		if (next.enabled !== this.idleSettings.enabled) {
			const elapsed = this.clock.getElapsedTime();
			this.idleBlendWeight = this.getIdleBlendWeight(elapsed);
			this.idleBlendStartWeight = this.idleBlendWeight;
			this.idleBlendTargetWeight = next.enabled ? 1 : 0;
			this.idleBlendStartTime = elapsed;
			this.idleBlendDuration = next.smoothSeconds;
		}
		this.idleSettings = next;
	}

	public resize(width: number, height: number): void {
		if (this.isDisposed || height === 0) return;
		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();
		this.renderer.setSize(width, height, false);
	}

	public setCameraPreset(preset: VrmCameraPreset): void {
		if (!this.currentVrm) return;
		const head = this.currentVrm.humanoid?.getNormalizedBoneNode('head');
		let headHeight = 1.35;
		if (head) {
			const headPos = new THREE.Vector3();
			head.getWorldPosition(headPos);
			if (headPos.y > 0.5) headHeight = headPos.y;
		}

		switch (preset) {
			case 'face':
				this.controls.target.set(0, headHeight, 0);
				this.camera.position.set(0, headHeight, 0.65);
				break;
			case 'upperBody':
				this.controls.target.set(0, headHeight * 0.85, 0);
				this.camera.position.set(0, headHeight * 0.9, 1.25);
				break;
			case 'fullBody':
				this.controls.target.set(0, headHeight * 0.55, 0);
				this.camera.position.set(0, headHeight * 0.65, 2.3);
				break;
		}
		this.controls.update();
	}

	public getCameraTransform(): VrmCameraTransform {
		return {
			position: {
				x: Number(this.camera.position.x.toFixed(4)),
				y: Number(this.camera.position.y.toFixed(4)),
				z: Number(this.camera.position.z.toFixed(4)),
			},
			target: {
				x: Number(this.controls.target.x.toFixed(4)),
				y: Number(this.controls.target.y.toFixed(4)),
				z: Number(this.controls.target.z.toFixed(4)),
			},
			zoom: this.camera.zoom,
		};
	}

	public setCameraTransform(t: VrmCameraTransform): void {
		this.camera.position.set(t.position.x, t.position.y, t.position.z);
		this.controls.target.set(t.target.x, t.target.y, t.target.z);
		if (t.zoom && Math.abs(t.zoom - this.camera.zoom) > 0.001) {
			this.camera.zoom = t.zoom;
			this.camera.updateProjectionMatrix();
		}
		this.controls.update();
	}

	public onCameraChange(callback: (transform: VrmCameraTransform) => void): () => void {
		let rafId: number | null = null;
		const listener = () => {
			if (rafId !== null) return;
			rafId = requestAnimationFrame(() => {
				rafId = null;
				callback(this.getCameraTransform());
			});
		};
		this.controls.addEventListener('change', listener);
		return () => {
			if (rafId !== null) cancelAnimationFrame(rafId);
			this.controls.removeEventListener('change', listener);
		};
	}

	/**
	 * Carga un modelo VRM desde una URL o un Blob (archivo local arrastrado por el usuario).
	 */
	public async loadModel(source: string | ArrayBuffer): Promise<VRM> {
		const loader = new GLTFLoader();
		loader.register((parser) => new VRMLoaderPlugin(parser));

		return new Promise<VRM>((resolve, reject) => {
			const onLoad = (gltf: GLTF) => {
				const vrm: VRM = gltf.userData.vrm;
				if (!vrm) {
					reject(new Error('El archivo no contiene un modelo VRM válido.'));
					return;
				}

				// Limpiar modelo anterior
				if (this.currentVrm) {
					this.clearSlimeMesh();
					this.scene.remove(this.currentVrm.scene);
					VRMUtils.deepDispose(this.currentVrm.scene);
				}
				this.bonePoseAngles.clear();
				this.boneScaleFactors.clear();
				this.boneRestScales.clear();

				// Ajustes de orientación VRM (rotación T-pose hacia cámara)
				VRMUtils.rotateVRM0(vrm);
				this.currentVrm = vrm;
				this.scene.add(vrm.scene);
				if (this.slimeActive) this.setSlimeActive(true);
				this.captureIdleRestPose();
				this.captureHandRestPose();
				this.smoothedArmDirectionsInitialized.fill(false);
				this.armSegmentTrackingActive.fill(false);
				this.armTrackingLossSeconds.fill(Number.POSITIVE_INFINITY);
				this.lastTrackedArmRotations.clear();

				// Aplicar inmediatamente la postura natural de descanso (eliminar Pose en T)
				this.updateIdlePose(this.clock.getElapsedTime());
				vrm.update(0);

				// Centrar objetivo en la cabeza del modelo si está disponible
				const head = vrm.humanoid?.getNormalizedBoneNode('head');
				if (head) {
					const headPos = new THREE.Vector3();
					head.getWorldPosition(headPos);
					this.controls.target.copy(headPos);
					this.camera.position.set(headPos.x, headPos.y + 0.02, headPos.z + 0.7);
					this.controls.update();
				}

				for (const cb of this.onModelLoadedCallbacks) {
					cb(vrm);
				}

				resolve(vrm);
			};

			if (typeof source === 'string') {
				loader.load(source, onLoad, undefined, reject);
			} else {
				loader.parse(source, '', onLoad, reject);
			}
		});
	}

	/**
	 * Transmite fonemas acústicos de vocales a la boca del modelo en tiempo real a 60 FPS.
	 */
	public setVowels(vowels: { A?: number; I?: number; U?: number; E?: number; O?: number }): void {
		if (!this.currentVrm?.expressionManager) return;

		const mgr = this.currentVrm.expressionManager;

		// VRM 1.0 (aa, ih, ou, ee, oh) y VRM 0.x (A, I, U, E, O)
		const setVal = (name1: string, name0: string, val: number) => {
			const safeVal = Math.max(0, Math.min(1, val));
			try {
				mgr.setValue(name1, safeVal);
			} catch {
				try {
					mgr.setValue(name0, safeVal);
				} catch {
					// Ignorar si el modelo no tiene la expresión
				}
			}
		};

		setVal('aa', 'A', vowels.A ?? 0);
		setVal('ih', 'I', vowels.I ?? 0);
		setVal('ou', 'U', vowels.U ?? 0);
		setVal('ee', 'E', vowels.E ?? 0);
		setVal('oh', 'O', vowels.O ?? 0);
	}

	public setFaceTracking(frame: Avatar2dFaceTracking | null): void {
		this.faceTracking = frame;
		const lookAt = this.currentVrm?.lookAt;
		if (frame && lookAt && this.faceTrackingLookAtAutoUpdate === null) {
			this.faceTrackingLookAtAutoUpdate = lookAt.autoUpdate;
			lookAt.autoUpdate = false;
		} else if (!frame && lookAt && this.faceTrackingLookAtAutoUpdate !== null) {
			lookAt.yaw = 0;
			lookAt.pitch = 0;
			lookAt.autoUpdate = this.faceTrackingLookAtAutoUpdate;
			if (lookAt.autoUpdate) lookAt.reset();
			this.faceTrackingLookAtAutoUpdate = null;
		}
		if (!frame && this.currentVrm?.expressionManager) {
			const manager = this.currentVrm.expressionManager;
			const values: Record<string, number> = {
				blink: 0,
				blinkLeft: 0,
				blinkRight: 0,
				browInnerUp: 0,
				browOuterUpLeft: 0,
				browOuterUpRight: 0,
				happy: this.activeEmotion.split(',').includes('happy') ? this.activeEmotionIntensity : 0,
			};
			for (const [name, value] of Object.entries(values)) {
				try {
					manager.setValue(name, value);
				} catch {
					// Ignorar expresiones que el modelo no declara.
				}
			}
		}
	}

	public setPoseTracking(
		landmarks: TrackingLandmark[] | null,
		worldLandmarks: TrackingLandmark[] | null = null,
	): void {
		this.poseTracking = landmarks;
		this.poseWorldTracking = worldLandmarks;
		if (!landmarks) {
			this.smoothedArmDirectionsInitialized.fill(false);
			this.armSegmentTrackingActive.fill(false);
			this.armTrackingLossSeconds.fill(Number.POSITIVE_INFINITY);
			this.lastTrackedArmRotations.clear();
		}
	}

	public setHandTracking(hands: TrackingHand[] | null): void {
		this.handTracking = hands;
	}

	/**
	 * Obtiene los nombres de todas las expresiones declaradas en el modelo VRM actual.
	 */
	public getAvailableExpressions(): string[] {
		if (!this.currentVrm?.expressionManager) return [];
		return this.currentVrm.expressionManager.expressions.map((e) => e.expressionName);
	}

	/**
	 * Activa una expresión facial (Alegría, Enojo, Tristeza, Sorpresa, etc.).
	 */
	public setExpression(name: string, intensity = 1.0): void {
		this.setExpressions([name], intensity);
	}

	public setExpressions(names: string[], intensity = 1.0, weights?: Record<string, number>): void {
		const mgr = this.currentVrm?.expressionManager;
		if (!mgr) return;

		const safeIntensity = Math.max(0, Math.min(1, intensity));
		this.activeEmotion = names.join(',') || 'neutral';
		this.activeEmotionIntensity = safeIntensity;
		const channels = new Set<string>(
			mgr.expressions.map((expression) => expression.expressionName),
		);
		for (const preset of VRM_EMOTIONS) {
			for (const name of Object.keys(preset.vrm0Blendshapes)) channels.add(name);
			for (const name of Object.keys(preset.vrm1Blendshapes)) channels.add(name);
		}

		for (const channel of channels) {
			try {
				mgr.setValue(channel, 0);
			} catch {
				// El modelo puede no declarar los alias de la otra versión VRM.
			}
		}

		const mixedValues = new Map<string, number>();
		for (const name of names) {
			const expressionIntensity =
				weights?.[name] !== undefined && Number.isFinite(weights[name])
					? Math.min(1, Math.max(0, weights[name]))
					: safeIntensity;
			if (mgr.expressions.some((expression) => expression.expressionName === name)) {
				mixedValues.set(name, expressionIntensity);
				continue;
			}
			const preset = VRM_EMOTIONS.find((item) => item.id === name);
			if (!preset || preset.id === 'neutral') continue;
			for (const [channel, weight] of Object.entries({
				...preset.vrm0Blendshapes,
				...preset.vrm1Blendshapes,
			})) {
				mixedValues.set(
					channel,
					Math.min(1, (mixedValues.get(channel) ?? 0) + weight * expressionIntensity),
				);
			}
		}

		for (const [channel, value] of mixedValues) {
			try {
				mgr.setValue(channel, value);
			} catch {
				// El modelo puede no declarar los alias de la otra versión VRM.
			}
		}
	}

	public resetExpressions(): void {
		this.setExpressions([], 0);
	}

	public setBoneRotation(boneName: string, degrees: number): void {
		const bone = boneName as VRMHumanBoneName;
		this.bonePoseAngles.set(bone, THREE.MathUtils.clamp(degrees, -90, 90));
	}

	public resetBonePose(boneName: string): void {
		const bone = boneName as VRMHumanBoneName;
		this.bonePoseAngles.delete(bone);
	}

	public setBoneScale(boneName: string, scale: number): void {
		const bone = boneName as VRMHumanBoneName;
		const node = this.currentVrm?.humanoid?.getRawBoneNode(bone);
		if (!node) return;
		if (!this.boneRestScales.has(bone)) this.boneRestScales.set(bone, node.scale.clone());
		this.boneScaleFactors.set(bone, THREE.MathUtils.clamp(scale, 0.5, 1.8));
	}

	public resetBoneScale(boneName: string): void {
		const bone = boneName as VRMHumanBoneName;
		const node = this.currentVrm?.humanoid?.getRawBoneNode(bone);
		const restScale = this.boneRestScales.get(bone);
		if (node && restScale) node.scale.copy(restScale);
		this.boneRestScales.delete(bone);
		this.boneScaleFactors.delete(bone);
	}

	public spawnEmojiRain(emojis: VrmFallingEmote[], settings: VrmEmojiRainSettings): void {
		const pool = emojis.filter((emoji) => emoji.text.trim()).slice(0, 12);
		if (!pool.length) return;
		const amount = THREE.MathUtils.clamp(Math.floor(settings.amount), 1, 40);
		for (let i = 0; i < amount; i += 1) {
			if (this.emojiSprites.length >= 60) {
				const oldest = this.emojiSprites.shift();
				if (oldest) this.disposeEmojiSprite(oldest.sprite);
			}
			const emoji = pool[i % pool.length];
			const canvas = document.createElement('canvas');
			canvas.width = 128;
			canvas.height = 128;
			const context = canvas.getContext('2d');
			if (!context) continue;
			context.font = '96px sans-serif';
			context.textAlign = 'center';
			context.textBaseline = 'middle';
			context.fillText(emoji.text, 64, 68);
			const texture = new THREE.CanvasTexture(canvas);
			texture.colorSpace = THREE.SRGBColorSpace;
			const material = new THREE.SpriteMaterial({
				map: texture,
				transparent: true,
				depthWrite: false,
			});
			const sprite = new THREE.Sprite(material);
			if (emoji.imageUrl) {
				const loader = new THREE.TextureLoader();
				loader.setCrossOrigin('anonymous');
				loader.load(emoji.imageUrl, (imageTexture) => {
					if (this.isDisposed || !sprite.parent) {
						imageTexture.dispose();
						return;
					}
					imageTexture.colorSpace = THREE.SRGBColorSpace;
					material.map?.dispose();
					material.map = imageTexture;
					material.needsUpdate = true;
				});
			}
			const size = THREE.MathUtils.clamp(settings.size, 0.08, 0.5);
			sprite.scale.set(size, size, 1);
			sprite.position.set(
				(Math.random() - 0.5) * 2 * THREE.MathUtils.clamp(settings.radius, 0.15, 1.5),
				2.4 + Math.random() * 0.8,
				0.2 + (Math.random() - 0.5) * 0.55,
			);
			this.scene.add(sprite);
			this.emojiSprites.push({
				sprite,
				velocity: new THREE.Vector3((Math.random() - 0.5) * 0.7, -0.2 - Math.random() * 0.5, 0),
				gravity: THREE.MathUtils.clamp(settings.gravity, 0.2, 4),
				expiresAt:
					this.clock.getElapsedTime() + THREE.MathUtils.clamp(settings.durationSeconds, 1, 20),
			});
		}
	}

	private disposeEmojiSprite(sprite: THREE.Sprite): void {
		this.scene.remove(sprite);
		(sprite.material as THREE.SpriteMaterial).map?.dispose();
		(sprite.material as THREE.Material).dispose();
	}

	private updateEmojiRain(delta: number, elapsed: number): void {
		for (let i = this.emojiSprites.length - 1; i >= 0; i -= 1) {
			const item = this.emojiSprites[i];
			item.velocity.y -= item.gravity * delta;
			item.sprite.position.addScaledVector(item.velocity, delta);
			if (item.sprite.position.y < 0.25 || elapsed >= item.expiresAt) {
				this.disposeEmojiSprite(item.sprite);
				this.emojiSprites.splice(i, 1);
			}
		}
	}

	private updateBonePoses(): void {
		const humanoid = this.currentVrm?.humanoid;
		if (!humanoid) return;
		for (const [bone, degrees] of this.bonePoseAngles) {
			const node = humanoid.getNormalizedBoneNode(bone);
			if (!node) continue;
			node.quaternion.multiply(
				this.idleTargetQuaternion.setFromAxisAngle(
					new THREE.Vector3(0, 0, 1),
					THREE.MathUtils.degToRad(degrees),
				),
			);
		}
	}

	private updateBoneScales(): void {
		const humanoid = this.currentVrm?.humanoid;
		if (!humanoid) return;
		for (const [bone, factor] of this.boneScaleFactors) {
			const node = humanoid.getRawBoneNode(bone);
			const restScale = this.boneRestScales.get(bone);
			if (node && restScale) node.scale.copy(restScale).multiplyScalar(factor);
		}
	}

	public spawnDropObject(kind: VrmDropObjectKind = 'random', forceMultiplier = 1): void {
		if (this.spawnedObjects.length >= 16) {
			const oldest = this.spawnedObjects.shift();
			if (oldest) this.disposeSpawnedObject(oldest.mesh);
		}
		const selectedKind =
			kind === 'random'
				? (['ball', 'rubber_duck', 'sneaker', 'apple', 'donut', 'heart', 'star'] as const)[
						Math.floor(Math.random() * 7)
					]
				: kind;
		const mesh = this.createDropObject(selectedKind);
		const humanoid = this.currentVrm?.humanoid;
		const head = humanoid?.getNormalizedBoneNode('head');
		const chest =
			humanoid?.getNormalizedBoneNode('chest') ??
			humanoid?.getNormalizedBoneNode('spine') ??
			humanoid?.getNormalizedBoneNode('hips');
		const target = new THREE.Vector3(0, 1.15, 0);
		const launch = new THREE.Vector3(0, 1.8, 0.65);
		if (this.currentVrm) this.currentVrm.scene.updateMatrixWorld(true);
		chest?.getWorldPosition(target);
		head?.getWorldPosition(launch);
		launch.x += (Math.random() - 0.5) * 0.85;
		launch.y += 0.22 + Math.random() * 0.38;
		launch.z += 0.45 + Math.random() * 0.3;
		mesh.position.copy(launch);
		this.scene.add(mesh);
		const velocity = target
			.sub(launch)
			.normalize()
			.multiplyScalar(
				(3.4 + Math.random() * 1.2) * THREE.MathUtils.clamp(forceMultiplier, 0.25, 2.5),
			);
		this.spawnedObjects.push({
			mesh,
			velocity,
			spin: new THREE.Vector3(
				2.5 + Math.random() * 3,
				1 + Math.random() * 2,
				2 + Math.random() * 3,
			),
			hitBones: new Set(),
			restitution:
				selectedKind === 'ball'
					? 0.76
					: selectedKind === 'rubber_duck' || selectedKind === 'donut'
						? 0.48
						: 0.22,
			mass:
				selectedKind === 'sneaker'
					? 0.8
					: selectedKind === 'rubber_duck' || selectedKind === 'heart' || selectedKind === 'star'
						? 0.38
						: 0.52,
			drag: selectedKind === 'ball' ? 0.12 : 0.3,
			collisionRadius: selectedKind === 'sneaker' ? 0.2 : selectedKind === 'apple' ? 0.13 : 0.16,
			floorY: selectedKind === 'sneaker' ? 0.1 : 0.13,
			expiresAt: this.clock.getElapsedTime() + 8,
		});
	}

	private createDropObject(kind: Exclude<VrmDropObjectKind, 'random'>): THREE.Group {
		const object = new THREE.Group();
		if (kind === 'ball') {
			const base = new THREE.MeshPhysicalMaterial({
				color: new THREE.Color().setHSL(Math.random(), 0.78, 0.56),
				roughness: 0.28,
				clearcoat: 0.55,
			});
			const white = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.42 });
			object.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 28, 20), base));
			const band = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.008, 8, 40), white);
			band.rotation.x = Math.PI / 2;
			object.add(band);
			const seam = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.006, 8, 40), white);
			seam.rotation.y = Math.PI / 2;
			object.add(seam);
		} else if (kind === 'rubber_duck') {
			const yellow = new THREE.MeshPhysicalMaterial({
				color: 0xffd43b,
				roughness: 0.24,
				clearcoat: 0.8,
			});
			const orange = new THREE.MeshStandardMaterial({ color: 0xef741f, roughness: 0.36 });
			const black = new THREE.MeshStandardMaterial({ color: 0x201b27, roughness: 0.3 });
			const body = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), yellow);
			body.scale.set(0.14, 0.115, 0.19);
			body.position.y = 0.04;
			object.add(body);
			const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 16), yellow);
			head.position.set(0.055, 0.16, 0);
			object.add(head);
			const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.09, 10), orange);
			beak.rotation.z = -Math.PI / 2;
			beak.position.set(0.14, 0.145, 0);
			object.add(beak);
			for (const side of [-1, 1]) {
				const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), black);
				eye.position.set(0.09, 0.19, side * 0.052);
				object.add(eye);
				const wing = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), yellow);
				wing.scale.set(0.065, 0.05, 0.035);
				wing.position.set(-0.01, 0.055, side * 0.15);
				object.add(wing);
			}
		} else if (kind === 'sneaker') {
			const upper = new THREE.MeshPhysicalMaterial({
				color: 0x4b4f7d,
				roughness: 0.48,
				clearcoat: 0.2,
			});
			const soleMaterial = new THREE.MeshStandardMaterial({ color: 0xf1eef1, roughness: 0.72 });
			const laceMaterial = new THREE.MeshStandardMaterial({ color: 0xe7e4ec, roughness: 0.55 });
			const soleShape = new THREE.Shape();
			soleShape.moveTo(-0.18, -0.055);
			soleShape.quadraticCurveTo(-0.19, -0.09, -0.14, -0.1);
			soleShape.lineTo(0.16, -0.1);
			soleShape.quadraticCurveTo(0.22, -0.08, 0.21, -0.035);
			soleShape.lineTo(-0.18, -0.055);
			const sole = new THREE.Mesh(
				new THREE.ExtrudeGeometry(soleShape, {
					depth: 0.12,
					bevelEnabled: true,
					bevelSegments: 2,
					bevelSize: 0.01,
					bevelThickness: 0.01,
				}),
				soleMaterial,
			);
			sole.position.z = -0.06;
			object.add(sole);
			const upperShape = new THREE.Shape();
			upperShape.moveTo(-0.16, -0.045);
			upperShape.quadraticCurveTo(-0.08, 0.015, -0.045, 0.11);
			upperShape.quadraticCurveTo(0.01, 0.16, 0.055, 0.115);
			upperShape.lineTo(0.1, 0.055);
			upperShape.quadraticCurveTo(0.17, 0.045, 0.2, 0.015);
			upperShape.quadraticCurveTo(0.22, -0.02, 0.16, -0.045);
			upperShape.closePath();
			const shoeBody = new THREE.Mesh(
				new THREE.ExtrudeGeometry(upperShape, {
					depth: 0.1,
					bevelEnabled: true,
					bevelSegments: 3,
					bevelSize: 0.018,
					bevelThickness: 0.014,
				}),
				upper,
			);
			shoeBody.position.z = -0.05;
			object.add(shoeBody);
			for (let i = 0; i < 3; i += 1) {
				const lace = new THREE.Mesh(
					new THREE.CylinderGeometry(0.004, 0.004, 0.07, 6),
					laceMaterial,
				);
				lace.position.set(-0.02 + i * 0.027, 0.075 - i * 0.008, 0.006);
				lace.rotation.z = -0.65;
				object.add(lace);
			}
		} else if (kind === 'apple') {
			const red = new THREE.MeshPhysicalMaterial({
				color: new THREE.Color().setHSL(0.96 + Math.random() * 0.05, 0.78, 0.48),
				roughness: 0.24,
				clearcoat: 0.68,
			});
			const green = new THREE.MeshStandardMaterial({ color: 0x548c37, roughness: 0.55 });
			const apple = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 16), red);
			apple.scale.set(1, 0.92, 0.95);
			object.add(apple);
			const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.055, 7), green);
			stem.position.y = 0.15;
			stem.rotation.z = -0.16;
			object.add(stem);
		} else if (kind === 'donut') {
			const dough = new THREE.MeshStandardMaterial({ color: 0xc8834d, roughness: 0.62 });
			const icing = new THREE.MeshPhysicalMaterial({
				color: new THREE.Color().setHSL(Math.random(), 0.72, 0.64),
				roughness: 0.27,
				clearcoat: 0.5,
			});
			object.add(new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.06, 14, 28), dough));
			const frosting = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.052, 12, 28), icing);
			frosting.scale.set(1, 0.82, 1);
			frosting.position.y = 0.018;
			object.add(frosting);
			const sprinkleColors = [0xffe066, 0xff6b6b, 0x7ec8e3, 0xffffff];
			for (let i = 0; i < 7; i += 1) {
				const angle = (i / 7) * Math.PI * 2;
				const sprinkle = new THREE.Mesh(
					new THREE.CylinderGeometry(0.005, 0.005, 0.035, 5),
					new THREE.MeshStandardMaterial({ color: sprinkleColors[i % sprinkleColors.length] }),
				);
				sprinkle.position.set(Math.cos(angle) * 0.12, 0.06, Math.sin(angle) * 0.12);
				sprinkle.rotation.z = Math.PI / 2 + angle;
				object.add(sprinkle);
			}
		} else if (kind === 'heart') {
			const heartShape = new THREE.Shape();
			heartShape.moveTo(0, -0.13);
			heartShape.bezierCurveTo(-0.26, 0.02, -0.18, 0.2, -0.07, 0.17);
			heartShape.bezierCurveTo(-0.02, 0.16, 0, 0.12, 0, 0.1);
			heartShape.bezierCurveTo(0.04, 0.2, 0.21, 0.2, 0.23, 0.07);
			heartShape.bezierCurveTo(0.25, -0.02, 0.12, -0.1, 0, -0.13);
			const heart = new THREE.Mesh(
				new THREE.ExtrudeGeometry(heartShape, {
					depth: 0.1,
					bevelEnabled: true,
					bevelSegments: 3,
					bevelSize: 0.025,
					bevelThickness: 0.025,
				}),
				new THREE.MeshPhysicalMaterial({ color: 0xf05b78, roughness: 0.32, clearcoat: 0.52 }),
			);
			heart.position.z = -0.05;
			object.add(heart);
		} else {
			const starShape = new THREE.Shape();
			for (let i = 0; i < 10; i += 1) {
				const radius = i % 2 === 0 ? 0.17 : 0.075;
				const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
				const x = Math.cos(angle) * radius;
				const y = Math.sin(angle) * radius;
				if (i === 0) starShape.moveTo(x, y);
				else starShape.lineTo(x, y);
			}
			starShape.closePath();
			const star = new THREE.Mesh(
				new THREE.ExtrudeGeometry(starShape, {
					depth: 0.1,
					bevelEnabled: true,
					bevelSegments: 2,
					bevelSize: 0.018,
					bevelThickness: 0.018,
				}),
				new THREE.MeshPhysicalMaterial({
					color: 0xffcf56,
					roughness: 0.28,
					metalness: 0.08,
					clearcoat: 0.6,
				}),
			);
			star.position.z = -0.05;
			object.add(star);
		}
		return object;
	}

	private disposeSpawnedObject(object: THREE.Group): void {
		this.scene.remove(object);
		object.traverse((child) => {
			if (!(child instanceof THREE.Mesh)) return;
			child.geometry.dispose();
			const materials = Array.isArray(child.material) ? child.material : [child.material];
			for (const material of materials) material.dispose();
		});
	}

	private resolveAvatarCollision(item: (typeof this.spawnedObjects)[number]): void {
		const humanoid = this.currentVrm?.humanoid;
		if (!humanoid) return;
		const colliders: Array<[VRMHumanBoneName, number]> = [
			['hips', 0.2],
			['spine', 0.2],
			['chest', 0.23],
			['head', 0.15],
			['leftUpperArm', 0.12],
			['rightUpperArm', 0.12],
			['leftUpperLeg', 0.14],
			['rightUpperLeg', 0.14],
		];
		const center = new THREE.Vector3();
		const normal = new THREE.Vector3();
		for (const [bone, radius] of colliders) {
			const node = humanoid.getNormalizedBoneNode(bone);
			if (!node) continue;
			node.getWorldPosition(center);
			normal.subVectors(item.mesh.position, center);
			const distance = normal.length();
			const minimumDistance = radius + item.collisionRadius;
			if (distance >= minimumDistance) {
				if (distance > minimumDistance + 0.12) item.hitBones.delete(bone);
				continue;
			}
			if (distance < 0.0001) normal.set(0, 1, 0);
			else normal.divideScalar(distance);
			item.mesh.position.addScaledVector(normal, minimumDistance - distance);
			const normalSpeed = item.velocity.dot(normal);
			if (normalSpeed < 0) {
				if (!item.hitBones.has(bone)) {
					item.hitBones.add(bone);
					this.triggerBoneHit(bone, normal, -normalSpeed);
				}
				item.velocity.addScaledVector(normal, -(1 + item.restitution) * normalSpeed);
			}
		}
	}

	private triggerBoneHit(bone: VRMHumanBoneName, normal: THREE.Vector3, speed: number): void {
		const axis = new THREE.Vector3(normal.z, normal.x * 0.3, -normal.x).normalize();
		this.boneHitReactions.set(bone, {
			startedAt: this.clock.getElapsedTime(),
			strength: THREE.MathUtils.clamp(speed * 0.045, 0.045, 0.24),
			axis,
		});
	}

	private updateBoneHitReactions(elapsed: number): void {
		const humanoid = this.currentVrm?.humanoid;
		if (!humanoid) return;
		for (const [bone, reaction] of this.boneHitReactions) {
			const age = elapsed - reaction.startedAt;
			if (age > 1.15) {
				this.boneHitReactions.delete(bone);
				continue;
			}
			const node = humanoid.getNormalizedBoneNode(bone);
			if (!node) continue;
			const angle = reaction.strength * Math.exp(-3.8 * age) * Math.sin(17 * age);
			node.quaternion.multiply(this.idleTargetQuaternion.setFromAxisAngle(reaction.axis, angle));
		}
	}

	private resolveObjectCollisions(): void {
		const delta = new THREE.Vector3();
		for (let i = 0; i < this.spawnedObjects.length; i += 1) {
			const first = this.spawnedObjects[i];
			for (let j = i + 1; j < this.spawnedObjects.length; j += 1) {
				const second = this.spawnedObjects[j];
				delta.subVectors(first.mesh.position, second.mesh.position);
				const distance = delta.length();
				const minimumDistance = first.collisionRadius + second.collisionRadius;
				if (distance >= minimumDistance) continue;
				if (distance < 0.0001) delta.set(1, 0, 0);
				else delta.divideScalar(distance);
				const inverseFirstMass = 1 / first.mass;
				const inverseSecondMass = 1 / second.mass;
				const inverseMassTotal = inverseFirstMass + inverseSecondMass;
				const overlap = minimumDistance - distance;
				first.mesh.position.addScaledVector(delta, (overlap * inverseFirstMass) / inverseMassTotal);
				second.mesh.position.addScaledVector(
					delta,
					(-overlap * inverseSecondMass) / inverseMassTotal,
				);
				const closingSpeed = first.velocity.clone().sub(second.velocity).dot(delta);
				if (closingSpeed >= 0) continue;
				const restitution = Math.min(first.restitution, second.restitution);
				const impulse = (-(1 + restitution) * closingSpeed) / inverseMassTotal;
				first.velocity.addScaledVector(delta, impulse * inverseFirstMass);
				second.velocity.addScaledVector(delta, -impulse * inverseSecondMass);
			}
		}
	}

	public setSlimeActive(active: boolean, color = this.slimeColor): void {
		this.setSlimeColor(color);
		if (!active) {
			this.slimeActive = false;
			this.slimeStartedAt = 0;
			this.clearSlimeMesh();
			return;
		}
		this.slimeActive = true;
		if (!this.currentVrm) return;
		if (this.slimeMesh) return;
		this.slimeStartedAt = this.clock.getElapsedTime();
		const material = new THREE.MeshPhysicalMaterial({
			color: this.slimeColor,
			transparent: true,
			opacity: 0.9,
			roughness: 0.08,
			metalness: 0,
			clearcoat: 0.95,
			clearcoatRoughness: 0.035,
			ior: 1.33,
			transmission: 0,
			depthWrite: true,
			side: THREE.DoubleSide,
		});
		material.onBeforeCompile = (shader) => {
			shader.uniforms.uSlimeTime = { value: 0 };
			shader.vertexShader = shader.vertexShader
				.replace('#include <common>', '#include <common>\nvarying vec3 vSlimePosition;')
				.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlimePosition = position;');
			shader.fragmentShader = shader.fragmentShader
				.replace(
					'#include <common>',
					'#include <common>\nuniform float uSlimeTime;\nvarying vec3 vSlimePosition;',
				)
				.replace(
					'#include <color_fragment>',
					`#include <color_fragment>
					float slimeFlow = sin(vSlimePosition.y * 13.0 - uSlimeTime * 1.8 + sin(vSlimePosition.x * 8.0 + uSlimeTime) * 0.7)
						* cos(vSlimePosition.z * 11.0 + uSlimeTime * 0.65);
					diffuseColor.rgb *= 0.91 + 0.13 * slimeFlow;`,
				)
				.replace(
					'#include <roughnessmap_fragment>',
					'#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + 0.035 * (1.0 - abs(slimeFlow)), 0.035, 0.22);',
				);
			material.userData.slimeUniforms = shader.uniforms;
		};
		material.customProgramCacheKey = () => 'vrm-slime-flow-v1';
		const slime = new MarchingCubes(24, material, false, false, 4000);
		slime.isolation = 80;
		slime.scale.set(0.9, 1.55, 0.78);
		slime.position.set(0, 1.15, 0);
		slime.frustumCulled = false;
		this.currentVrm.scene.add(slime);
		this.slimeMesh = slime;
		this.slimeLastSimulationTime = this.clock.getElapsedTime();
		this.slimeLastMeshUpdate = -1;
		this.slimeSimulationAccumulator = 0;
		this.slimeEmissionTime = this.clock.getElapsedTime();
		this.slimeDrops = [];
	}

	public setSlimeColor(color: string): void {
		if (!/^#[\da-f]{6}$/i.test(color)) return;
		this.slimeColor = color;
		const materials = this.slimeMesh
			? Array.isArray(this.slimeMesh.material)
				? this.slimeMesh.material
				: [this.slimeMesh.material]
			: [];
		for (const material of materials) {
			if (material instanceof THREE.MeshStandardMaterial) material.color.set(color);
		}
	}

	private clearSlimeMesh(): void {
		if (!this.slimeMesh) return;
		this.slimeMesh.parent?.remove(this.slimeMesh);
		this.slimeMesh.geometry.dispose();
		const materials = Array.isArray(this.slimeMesh.material)
			? this.slimeMesh.material
			: [this.slimeMesh.material];
		for (const material of materials) material.dispose();
		this.slimeMesh = null;
		this.slimeDrops = [];
	}

	private updateSlime(elapsed: number): void {
		const slime = this.slimeMesh;
		const vrm = this.currentVrm;
		const humanoid = vrm?.humanoid;
		if (!slime || !this.slimeActive || !vrm || !humanoid) return;

		const bonePoints: Array<{
			bone: VRMHumanBoneName;
			field: THREE.Vector3;
			local: THREE.Vector3;
			radius: number;
		}> = [];
		const collisionBones: Array<[VRMHumanBoneName, number]> = [
			['head', 0.15],
			['neck', 0.12],
			['upperChest', 0.2],
			['chest', 0.22],
			['spine', 0.2],
			['hips', 0.22],
			['leftShoulder', 0.13],
			['rightShoulder', 0.13],
			['leftUpperArm', 0.105],
			['rightUpperArm', 0.105],
			['leftLowerArm', 0.08],
			['rightLowerArm', 0.08],
			['leftHand', 0.075],
			['rightHand', 0.075],
			['leftUpperLeg', 0.14],
			['rightUpperLeg', 0.14],
			['leftLowerLeg', 0.11],
			['rightLowerLeg', 0.11],
			['leftFoot', 0.09],
			['rightFoot', 0.09],
		];
		for (const [bone, radius] of collisionBones) {
			const node = humanoid.getNormalizedBoneNode(bone);
			if (!node) continue;
			const local = vrm.scene.worldToLocal(node.getWorldPosition(new THREE.Vector3()));
			bonePoints.push({
				bone,
				local,
				radius,
				field: new THREE.Vector3(
					THREE.MathUtils.clamp(0.5 + local.x / 0.9, 0.04, 0.96),
					THREE.MathUtils.clamp(0.5 + (local.y - 1.15) / 1.55, 0.04, 0.96),
					THREE.MathUtils.clamp(0.5 + local.z / 0.78, 0.04, 0.96),
				),
			});
		}
		const fillProgress = THREE.MathUtils.clamp((elapsed - this.slimeStartedAt) / 5, 0, 1);
		const headBone = bonePoints.find(({ bone }) => bone === 'head');
		const hipsBone = bonePoints.find(({ bone }) => bone === 'hips');
		const lowestBone = bonePoints.reduce(
			(lowest, point) => (point.local.y < lowest.local.y ? point : lowest),
			hipsBone ?? bonePoints[0],
		);
		const fillFrontY = THREE.MathUtils.lerp(
			headBone?.local.y ?? 1.7,
			lowestBone.local.y,
			fillProgress,
		);

		const frameDelta = Math.min(Math.max(0, elapsed - this.slimeLastSimulationTime), 0.1);
		this.slimeLastSimulationTime = elapsed;
		this.slimeSimulationAccumulator += frameDelta;
		const step = 1 / 30;
		const offset = new THREE.Vector3();
		const relativeVelocity = new THREE.Vector3();
		while (this.slimeSimulationAccumulator >= step) {
			if (elapsed >= this.slimeEmissionTime) {
				const emitters = bonePoints.filter(
					({ bone, local }) =>
						bone === 'head' || (local.y >= fillFrontY - 0.12 && local.y <= fillFrontY + 0.16),
				);
				if (emitters.length > 0) {
					const emitter = emitters[Math.floor(Math.random() * emitters.length)];
					const position = emitter.local.clone();
					position.y += emitter.radius + 0.08;
					position.x += (Math.random() - 0.5) * 0.09;
					position.z += (Math.random() - 0.5) * 0.08;
					this.slimeDrops.push({
						position,
						velocity: new THREE.Vector3(
							(Math.random() - 0.5) * 0.16,
							-0.12,
							(Math.random() - 0.5) * 0.12,
						),
						acceleration: new THREE.Vector3(),
						radius: 0.025 + Math.random() * 0.012,
						age: 0,
					});
				}
				this.slimeEmissionTime = elapsed + 0.16;
			}

			for (const drop of this.slimeDrops) drop.acceleration.set(0, -1.25, 0);
			const interactionRadius = 0.19;
			for (let i = 0; i < this.slimeDrops.length; i += 1) {
				const first = this.slimeDrops[i];
				for (let j = i + 1; j < this.slimeDrops.length; j += 1) {
					const second = this.slimeDrops[j];
					offset.subVectors(second.position, first.position);
					const distance = offset.length();
					if (distance <= 0.0001 || distance >= interactionRadius) continue;
					const influence = 1 - distance / interactionRadius;
					const direction = offset.multiplyScalar(1 / distance);
					const cohesion = influence * 1.8;
					first.acceleration.addScaledVector(direction, cohesion);
					second.acceleration.addScaledVector(direction, -cohesion);
					relativeVelocity.subVectors(second.velocity, first.velocity);
					first.acceleration.addScaledVector(relativeVelocity, influence * 3.2);
					second.acceleration.addScaledVector(relativeVelocity, -influence * 3.2);
					const minDistance = first.radius + second.radius;
					if (distance < minDistance) {
						const push = (minDistance - distance) * 8;
						first.acceleration.addScaledVector(direction, -push);
						second.acceleration.addScaledVector(direction, push);
					}
				}
			}

			for (const drop of this.slimeDrops) {
				drop.velocity.addScaledVector(drop.acceleration, step);
				drop.velocity.multiplyScalar(0.985);
				drop.position.addScaledVector(drop.velocity, step);
				drop.age += step;
				for (const { local: center, radius } of bonePoints) {
					offset.subVectors(drop.position, center);
					const distance = offset.length();
					const surfaceRadius = radius + drop.radius;
					if (distance >= surfaceRadius || distance <= 0.0001) continue;
					const normal = offset.multiplyScalar(1 / distance);
					drop.position.copy(center).addScaledVector(normal, surfaceRadius);
					const inwardVelocity = drop.velocity.dot(normal);
					if (inwardVelocity < 0) drop.velocity.addScaledVector(normal, -inwardVelocity);
					drop.velocity.multiplyScalar(0.82);
				}
			}
			for (let i = this.slimeDrops.length - 1; i >= 0; i -= 1) {
				const drop = this.slimeDrops[i];
				if (drop.age >= 5 || drop.position.y <= 0.55) this.slimeDrops.splice(i, 1);
			}
			if (this.slimeDrops.length > 80) this.slimeDrops.splice(0, this.slimeDrops.length - 80);
			this.slimeSimulationAccumulator -= step;
		}

		const slimeMaterials = Array.isArray(slime.material) ? slime.material : [slime.material];
		for (const material of slimeMaterials) {
			const uniforms = material.userData.slimeUniforms as
				| { uSlimeTime?: { value: number } }
				| undefined;
			if (uniforms?.uSlimeTime) uniforms.uSlimeTime.value = elapsed;
		}
		if (elapsed - this.slimeLastMeshUpdate < 1 / 12) return;
		slime.reset();
		for (const { bone, field, local } of bonePoints) {
			const isSource = bone === 'head' || bone === 'leftShoulder' || bone === 'rightShoulder';
			if (local.y < fillFrontY - 0.04) continue;
			const strength = isSource
				? 0.16
				: bone === 'chest' || bone === 'upperChest'
					? 0.12 * fillProgress
					: 0.08 * fillProgress;
			slime.addBall(field.x, field.y, field.z, strength, 14);
		}
		const findBone = (bone: VRMHumanBoneName) => bonePoints.find((point) => point.bone === bone);
		const head = findBone('head');
		const chest = findBone('chest') ?? findBone('upperChest') ?? findBone('spine');
		const hips = findBone('hips') ?? chest;
		const trails: Array<[typeof head, typeof hips, number, number]> = [
			[head, hips, 0, 0],
			[findBone('leftShoulder'), hips, 0.12, 1.7],
			[findBone('rightShoulder'), hips, 0.2, 3.4],
			[chest, hips, 0.36, 5.1],
			[hips, findBone('leftFoot'), 0.58, 2.1],
			[hips, findBone('rightFoot'), 0.58, 4.2],
			[findBone('leftShoulder'), findBone('leftHand'), 0.18, 0.9],
			[findBone('rightShoulder'), findBone('rightHand'), 0.18, 3.9],
		];
		for (const [from, to, startAt, phase] of trails) {
			if (!from || !to) continue;
			const pathProgress = THREE.MathUtils.clamp((fillProgress - startAt) / (1 - startAt), 0, 1);
			if (pathProgress <= 0.005) continue;
			const pulsePosition = ((elapsed * 0.42 + phase * 0.13) % 1) * pathProgress;
			const segmentCount = Math.max(1, Math.ceil(pathProgress * 12));
			for (let i = 0; i <= segmentCount; i += 1) {
				const t = (i / segmentCount) * pathProgress;
				const wave = elapsed * 2.8 - t * 8 + phase;
				const local = from.local.clone().lerp(to.local, t);
				local.x += Math.sin(wave) * 0.035 * Math.sin(Math.PI * t);
				local.y += Math.sin(wave * 0.72) * 0.012;
				local.z += 0.12 + Math.cos(wave * 0.8) * 0.018;
				const field = new THREE.Vector3(
					THREE.MathUtils.clamp(0.5 + local.x / 0.9, 0.04, 0.96),
					THREE.MathUtils.clamp(0.5 + (local.y - 1.15) / 1.55, 0.04, 0.96),
					THREE.MathUtils.clamp(0.5 + local.z / 0.78, 0.04, 0.96),
				);
				const pulse = Math.exp(-(((t - pulsePosition) / 0.11) ** 2)) * 0.14;
				slime.addBall(field.x, field.y, field.z, 0.2 + pulse, 14);
			}
		}
		for (const drop of this.slimeDrops) {
			const point = new THREE.Vector3(
				THREE.MathUtils.clamp(0.5 + drop.position.x / 0.9, 0.04, 0.96),
				THREE.MathUtils.clamp(0.5 + (drop.position.y - 1.15) / 1.55, 0.04, 0.96),
				THREE.MathUtils.clamp(0.5 + drop.position.z / 0.78, 0.04, 0.96),
			);
			const surfaceStrength = 0.18 + drop.radius * 0.8;
			slime.addBall(point.x, point.y, point.z, surfaceStrength, 14);
		}
		slime.update();
		this.slimeLastMeshUpdate = elapsed;
	}

	private scheduleNextBlink(): void {
		// Parpadeo natural cada 2.5 a 5 segundos
		const delay = 2.5 + Math.random() * 2.5;
		this.nextBlinkTime = this.clock.getElapsedTime() + delay;
	}

	private updateBlink(elapsed: number): void {
		if (!this.currentVrm?.expressionManager) return;
		const mgr = this.currentVrm.expressionManager;

		if (!this.isBlinking && elapsed >= this.nextBlinkTime) {
			this.isBlinking = true;
			this.blinkStartTime = elapsed;
		}

		if (this.isBlinking) {
			const progress = (elapsed - this.blinkStartTime) / this.blinkDuration;
			if (progress >= 1.0) {
				this.isBlinking = false;
				try {
					mgr.setValue('blink', 0);
				} catch {
					// Ignorar si el modelo no soporta parpadeo
				}
				this.scheduleNextBlink();
			} else {
				// Curva suave senoidal para cierre y apertura de párpados
				const blinkVal = Math.sin(progress * Math.PI);
				try {
					mgr.setValue('blink', blinkVal);
				} catch {
					// Ignorar si el modelo no soporta parpadeo
				}
			}
		}
	}

	private captureIdleRestPose(): void {
		this.idleRestRotations.clear();
		const humanoid = this.currentVrm?.humanoid;
		if (!humanoid) return;

		for (const boneName of VRM_IDLE_BONES) {
			const node = humanoid.getNormalizedBoneNode(boneName as VRMHumanBoneName);
			if (node) this.idleRestRotations.set(boneName, node.quaternion.clone());
		}
	}

	private getIdleBlendWeight(elapsed: number): number {
		if (this.idleBlendDuration <= 0) return this.idleBlendTargetWeight;
		const progress = THREE.MathUtils.clamp(
			(elapsed - this.idleBlendStartTime) / this.idleBlendDuration,
			0,
			1,
		);
		return THREE.MathUtils.lerp(this.idleBlendStartWeight, this.idleBlendTargetWeight, progress);
	}

	/** Applies the sampled idle as a local quaternion offset from the model's normalized rest pose. */
	private updateIdlePose(elapsed: number): void {
		const humanoid = this.currentVrm?.humanoid;
		if (!humanoid) return;

		this.idleBlendWeight = this.getIdleBlendWeight(elapsed);
		const pose = sampleVrmIdlePose(elapsed, this.idleSettings);

		for (const [boneName, offset] of Object.entries(pose) as [VrmIdleBoneName, VrmIdleRotation][]) {
			this.applyIdleRotation(humanoid, boneName, offset, this.idleBlendWeight);
		}

		// Keep T-pose models relaxed until a reliable arm landmark is available.
		for (const [boneName, offset] of Object.entries(VRM_RELAXED_ARM_POSE) as [
			VrmIdleBoneName,
			VrmIdleRotation,
		][]) {
			this.applyIdleRotation(humanoid, boneName, offset, 1);
		}
	}

	private updateFaceTrackingPose(): void {
		const frame = this.faceTracking;
		const vrm = this.currentVrm;
		if (!frame || !vrm) return;

		const head = vrm.humanoid?.getNormalizedBoneNode('head');
		if (head) {
			this.faceTrackingEuler.set(
				THREE.MathUtils.clamp(
					frame.headRotation ? -frame.headRotation.pitch : -frame.angleY * 0.38,
					-0.7,
					0.7,
				),
				THREE.MathUtils.clamp(frame.headRotation?.yaw ?? frame.angleX * 0.48, -0.85, 0.85),
				THREE.MathUtils.clamp(
					frame.headRotation ? -frame.headRotation.roll : -frame.angleZ * 0.35,
					-0.65,
					0.65,
				),
				'YXZ',
			);
			this.faceTrackingDelta.setFromEuler(this.faceTrackingEuler);
			head.quaternion.multiply(this.faceTrackingDelta);
		}

		if (vrm.lookAt) {
			vrm.lookAt.yaw = THREE.MathUtils.clamp(frame.eyeBallX * 30, -30, 30);
			vrm.lookAt.pitch = THREE.MathUtils.clamp(frame.eyeBallY * 20, -20, 20);
		}

		const expressions = vrm.expressionManager;
		if (!expressions) return;
		const available = new Set(expressions.expressions.map(({ expressionName }) => expressionName));
		const setIfAvailable = (name: string, value: number) => {
			if (!available.has(name)) return;
			try {
				expressions.setValue(name, THREE.MathUtils.clamp(value, 0, 1));
			} catch {
				// Los modelos VRM pueden omitir expresiones opcionales.
			}
		};
		const recognizeExpressions = frame.expressionRecognitionEnabled ?? false;
		for (const [name, value] of Object.entries(frame.blendshapes ?? {})) {
			const independentFaceMotion = /^(eyeBlink|eyeLook|jawOpen|brow)/.test(name);
			setIfAvailable(name, recognizeExpressions || independentFaceMotion ? value : 0);
		}
		const blinkLeft = 1 - frame.eyeLOpen;
		const blinkRight = 1 - frame.eyeROpen;
		setIfAvailable('blinkLeft', blinkLeft);
		setIfAvailable('blinkRight', blinkRight);
		setIfAvailable('blink', (blinkLeft + blinkRight) / 2);
		const manualHappy = this.activeEmotion.split(',').includes('happy')
			? this.activeEmotionIntensity
			: 0;
		setIfAvailable('happy', Math.max(recognizeExpressions ? frame.smile : 0, manualHappy));
		const hasDedicatedBrowExpressions = [...available].some((name) => name.startsWith('brow'));
		const browMovement = (frame.browLY + frame.browRY) * 0.45;
		setIfAvailable(
			'surprised',
			Math.max(
				recognizeExpressions ? Math.max(browMovement, frame.mouthOpen * 0.55) : 0,
				!hasDedicatedBrowExpressions ? browMovement : 0,
			),
		);
		setIfAvailable('browInnerUp', (frame.browLY + frame.browRY) / 2);
		setIfAvailable('browOuterUpLeft', frame.browLY);
		setIfAvailable('browOuterUpRight', frame.browRY);
	}

	private captureHandRestPose(): void {
		this.handRestRotations.clear();
		this.smoothedHandRotations.clear();
		this.handTrackingLossSeconds = {
			left: Number.POSITIVE_INFINITY,
			right: Number.POSITIVE_INFINITY,
		};
		this.handRestWorldRotations.clear();
		this.handRestPalmBases.clear();
		const humanoid = this.currentVrm?.humanoid;
		if (!humanoid) return;
		this.currentVrm?.scene.updateMatrixWorld(true);
		for (const side of ['left', 'right'] as const) {
			const hand = humanoid.getNormalizedBoneNode(`${side}Hand` as VRMHumanBoneName);
			const index = humanoid.getNormalizedBoneNode(`${side}IndexProximal` as VRMHumanBoneName);
			const middle = humanoid.getNormalizedBoneNode(`${side}MiddleProximal` as VRMHumanBoneName);
			const little = humanoid.getNormalizedBoneNode(`${side}LittleProximal` as VRMHumanBoneName);
			if (hand) {
				this.handRestRotations.set(`${side}Hand` as VRMHumanBoneName, hand.quaternion.clone());
				this.handRestWorldRotations.set(side, hand.getWorldQuaternion(new THREE.Quaternion()));
			}
			if (hand && index && middle && little) {
				hand.getWorldPosition(this.handOrigin);
				index.getWorldPosition(this.handWidthAxis);
				little.getWorldPosition(this.handNormalAxis);
				middle.getWorldPosition(this.handForwardAxis);
				this.handWidthAxis.sub(this.handNormalAxis).normalize();
				this.handForwardAxis.sub(this.handOrigin);
				this.handForwardAxis.addScaledVector(
					this.handWidthAxis,
					-this.handForwardAxis.dot(this.handWidthAxis),
				);
				if (this.handWidthAxis.lengthSq() > 1e-6 && this.handForwardAxis.lengthSq() > 1e-6) {
					this.handForwardAxis.normalize();
					this.handNormalAxis.crossVectors(this.handWidthAxis, this.handForwardAxis).normalize();
					this.handRestPalmBases.set(
						side,
						new THREE.Matrix4().makeBasis(
							this.handWidthAxis,
							this.handForwardAxis,
							this.handNormalAxis,
						),
					);
				}
			}
			for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Little'] as const) {
				for (const segment of ['Proximal', 'Intermediate', 'Distal'] as const) {
					const bone = `${side}${finger}${segment}` as VRMHumanBoneName;
					const node = humanoid.getNormalizedBoneNode(bone);
					if (node) this.handRestRotations.set(bone, node.quaternion.clone());
				}
			}
		}
	}

	private updatePoseTracking(delta: number): void {
		const humanoid = this.currentVrm?.humanoid;
		if (!humanoid) return;
		const landmarks = this.poseWorldTracking?.length
			? this.poseWorldTracking
			: (this.poseTracking ?? []);
		this.currentVrm?.scene.updateMatrixWorld(true);
		this.camera.getWorldQuaternion(this.armViewRotation);
		const armPairs = [
			{ side: 'left' as const, shoulder: 11, elbow: 13, wrist: 15 },
			{ side: 'right' as const, shoulder: 12, elbow: 14, wrist: 16 },
		];

		for (const [index, arm] of armPairs.entries()) {
			const upperBoneName = `${arm.side}UpperArm` as VRMHumanBoneName;
			const lowerBoneName = `${arm.side}LowerArm` as VRMHumanBoneName;
			const upperBone = humanoid.getNormalizedBoneNode(upperBoneName);
			const lowerBone = humanoid.getNormalizedBoneNode(lowerBoneName);
			const handBone = humanoid.getNormalizedBoneNode(`${arm.side}Hand` as VRMHumanBoneName);
			const shoulder = landmarks[arm.shoulder];
			const elbow = landmarks[arm.elbow];
			const wrist = landmarks[arm.wrist];

			if (upperBone && lowerBone) {
				this.updateArmSegment(
					index * 2,
					upperBoneName,
					upperBone,
					lowerBone,
					shoulder,
					elbow,
					delta,
				);
			}
			this.currentVrm?.scene.updateMatrixWorld(true);
			if (lowerBone && handBone) {
				this.updateArmSegment(
					index * 2 + 1,
					lowerBoneName,
					lowerBone,
					handBone,
					elbow,
					wrist,
					delta,
				);
			} else if (lowerBone) {
				this.holdTrackedArmSegment(index * 2 + 1, lowerBoneName, lowerBone, delta);
			}
		}
	}

	private updateArmSegment(
		index: number,
		boneName: VRMHumanBoneName,
		bone: THREE.Object3D,
		child: THREE.Object3D,
		from: TrackingLandmark | undefined,
		to: TrackingLandmark | undefined,
		delta: number,
	): void {
		const confidence =
			from && to
				? Math.min(from.visibility ?? from.presence ?? 1, to.visibility ?? to.presence ?? 1)
				: 0;
		const confidenceThreshold = this.armSegmentTrackingActive[index] ? 0.25 : 0.35;
		if (from && to && confidence >= confidenceThreshold) {
			this.setPoseDirection(from, to);
			if (this.armTargetDirection.lengthSq() > 1e-6) {
				this.armSegmentTrackingActive[index] = true;
				this.armTrackingLossSeconds[index] = 0;
				this.smoothArmDirection(index, delta, confidence);
				this.alignBoneToDirection(bone, child, this.armTargetDirection);
				this.lastTrackedArmRotations.set(boneName, bone.quaternion.clone());
				return;
			}
		}
		this.holdTrackedArmSegment(index, boneName, bone, delta);
	}

	private holdTrackedArmSegment(
		index: number,
		boneName: VRMHumanBoneName,
		bone: THREE.Object3D,
		delta: number,
	): void {
		const lastRotation = this.lastTrackedArmRotations.get(boneName);
		if (!lastRotation) return;

		this.armTrackingLossSeconds[index] += delta;
		const lossSeconds = this.armTrackingLossSeconds[index];
		if (lossSeconds <= ARM_OCCLUSION_HOLD_SECONDS) {
			bone.quaternion.copy(lastRotation);
			return;
		}

		const releaseProgress = THREE.MathUtils.clamp(
			(lossSeconds - ARM_OCCLUSION_HOLD_SECONDS) / ARM_OCCLUSION_RELEASE_SECONDS,
			0,
			1,
		);
		const easedProgress = releaseProgress * releaseProgress * (3 - 2 * releaseProgress);
		this.armReleaseTarget.copy(bone.quaternion);
		bone.quaternion.copy(lastRotation).slerp(this.armReleaseTarget, easedProgress);
		if (releaseProgress >= 1) {
			this.lastTrackedArmRotations.delete(boneName);
			this.armSegmentTrackingActive[index] = false;
			this.smoothedArmDirectionsInitialized[index] = false;
			this.smoothedArmDirections[index].set(0, 0, 0);
		}
	}

	private smoothArmDirection(index: number, delta: number, confidence: number): void {
		const smoothed = this.smoothedArmDirections[index];
		if (!smoothed) return;
		if (!this.smoothedArmDirectionsInitialized[index]) {
			smoothed.copy(this.armTargetDirection);
			this.smoothedArmDirectionsInitialized[index] = true;
		} else {
			const responseHz = 6 + 18 * THREE.MathUtils.clamp(confidence, 0, 1);
			smoothed.lerp(this.armTargetDirection, 1 - Math.exp(-delta * responseHz));
		}
		if (smoothed.lengthSq() > 1e-6) smoothed.normalize();
		this.armTargetDirection.copy(smoothed);
	}

	private alignBoneToDirection(
		bone: THREE.Object3D,
		child: THREE.Object3D,
		targetLocalDirection: THREE.Vector3,
	): void {
		bone.getWorldPosition(this.armFromDirection);
		child.getWorldPosition(this.armToDirection);
		this.armFromDirection.subVectors(this.armToDirection, this.armFromDirection);
		this.alignBoneToWorldDirection(bone, this.armFromDirection, targetLocalDirection);
	}

	private alignBoneToWorldDirection(
		bone: THREE.Object3D,
		currentWorldDirection: THREE.Vector3,
		targetLocalDirection: THREE.Vector3,
		targetIsWorldDirection = false,
	): void {
		if (currentWorldDirection.lengthSq() < 1e-8) return;
		currentWorldDirection.normalize();
		this.armTargetWorldDirection.copy(targetLocalDirection);
		if (!targetIsWorldDirection) this.armTargetWorldDirection.applyQuaternion(this.armViewRotation);
		this.armTargetWorldDirection.normalize();
		this.armWorldDelta.setFromUnitVectors(currentWorldDirection, this.armTargetWorldDirection);
		const parent = bone.parent;
		if (!parent) return;
		parent.getWorldQuaternion(this.armParentRotation);
		this.armLocalDelta
			.copy(this.armParentRotation)
			.invert()
			.multiply(this.armWorldDelta)
			.multiply(this.armParentRotation);
		bone.quaternion.premultiply(this.armLocalDelta);
	}

	private alignBoneToWorldVector(
		bone: THREE.Object3D,
		child: THREE.Object3D | null,
		targetWorldDirection: THREE.Vector3,
	): void {
		let currentWorldDirection: THREE.Vector3;
		if (child) {
			bone.getWorldPosition(this.armFromDirection);
			child.getWorldPosition(this.armToDirection);
			currentWorldDirection = this.armToDirection.sub(this.armFromDirection);
		} else {
			const parent = bone.parent;
			if (!parent) return;
			parent.getWorldPosition(this.armFromDirection);
			bone.getWorldPosition(this.armToDirection);
			currentWorldDirection = this.armToDirection.sub(this.armFromDirection);
		}
		this.alignBoneToWorldDirection(bone, currentWorldDirection, targetWorldDirection, true);
	}

	private alignBoneToParentDirection(
		bone: THREE.Object3D,
		targetLocalDirection: THREE.Vector3,
	): void {
		const parent = bone.parent;
		if (!parent) return;
		parent.getWorldPosition(this.armFromDirection);
		bone.getWorldPosition(this.armToDirection);
		this.armFromDirection.subVectors(this.armToDirection, this.armFromDirection);
		this.alignBoneToWorldDirection(bone, this.armFromDirection, targetLocalDirection);
	}

	private applyTrackedFinger(
		side: 'left' | 'right',
		finger: 'Thumb' | 'Index' | 'Middle' | 'Ring' | 'Little',
		pointsByJoint: number[],
		segments: number,
		landmarks: TrackingLandmark[],
		delta: number,
	): void {
		const humanoid = this.currentVrm?.humanoid;
		if (!humanoid) return;
		const segmentNames =
			finger === 'Thumb' ? ['Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal'];
		this.fingerPreviousDirection.set(0, 0, 0);
		for (let segment = 0; segment < segments; segment += 1) {
			const from = landmarks[pointsByJoint[segment]];
			const to = landmarks[pointsByJoint[segment + 1]];
			const boneName = `${side}${finger}${segmentNames[segment]}` as VRMHumanBoneName;
			const bone = humanoid.getNormalizedBoneNode(boneName);
			if (!from || !to || !bone) continue;
			this.handCameraDirection
				.set(to.x - from.x, from.y - to.y, from.z - to.z)
				.applyQuaternion(this.handCameraRotation)
				.applyMatrix4(this.handLiveBasisInverse)
				.transformDirection(this.handAvatarPalmBasis);
			if (this.handCameraDirection.lengthSq() < 1e-6) continue;
			if (segment > 0 && this.fingerPreviousDirection.lengthSq() > 1e-6) {
				const maximumBendDegrees = finger === 'Thumb' ? 115 : segment === 1 ? 140 : 120;
				const bendRadians = Math.acos(
					THREE.MathUtils.clamp(this.fingerPreviousDirection.dot(this.handCameraDirection), -1, 1),
				);
				const maximumBendRadians = THREE.MathUtils.degToRad(maximumBendDegrees);
				if (bendRadians > maximumBendRadians) {
					this.fingerBendAxis.crossVectors(this.fingerPreviousDirection, this.handCameraDirection);
					if (this.fingerBendAxis.lengthSq() < 1e-6) {
						this.fingerBendAxis.copy(this.handNormalAxis);
					}
					if (this.fingerBendAxis.lengthSq() > 1e-6) {
						this.fingerBendAxis.normalize();
						this.handCameraDirection
							.copy(this.fingerPreviousDirection)
							.applyAxisAngle(this.fingerBendAxis, maximumBendRadians);
					}
				}
			}
			this.fingerPreviousDirection.copy(this.handCameraDirection).normalize();
			const child =
				segment + 1 < segments
					? humanoid.getNormalizedBoneNode(
							`${side}${finger}${segmentNames[segment + 1]}` as VRMHumanBoneName,
						)
					: null;
			this.alignBoneToWorldVector(bone, child, this.handCameraDirection);
			this.smoothTrackedHandBone(boneName, bone, delta);
			this.currentVrm?.scene.updateMatrixWorld(true);
		}
	}

	private smoothTrackedHandBone(
		boneName: VRMHumanBoneName,
		bone: THREE.Object3D,
		delta: number,
	): void {
		const current = this.smoothedHandRotations.get(boneName) ?? bone.quaternion.clone();
		current.slerp(bone.quaternion, 1 - Math.exp(-delta * 18));
		this.smoothedHandRotations.set(boneName, current.clone());
		bone.quaternion.copy(current);
	}

	private releaseHandPose(side: 'left' | 'right', delta: number): void {
		this.handTrackingLossSeconds[side] += delta;
		if (this.handTrackingLossSeconds[side] <= 0.12) return;
		const blend = 1 - Math.exp(-delta * 8);
		for (const [boneName, rest] of this.handRestRotations) {
			if (!boneName.startsWith(side)) continue;
			const node = this.currentVrm?.humanoid?.getNormalizedBoneNode(boneName);
			if (!node) continue;
			const current = this.smoothedHandRotations.get(boneName) ?? rest.clone();
			current.slerp(rest, blend);
			this.smoothedHandRotations.set(boneName, current.clone());
			node.quaternion.copy(current);
		}
	}

	private updateHandTrackingPose(delta: number): void {
		const humanoid = this.currentVrm?.humanoid;
		if (!humanoid || this.handRestRotations.size === 0) return;
		for (const [bone, rest] of this.handRestRotations) {
			const node = humanoid.getNormalizedBoneNode(bone);
			if (node) node.quaternion.copy(rest);
		}
		const hands = this.handTracking;
		if (!hands?.length) {
			this.releaseHandPose('left', delta);
			this.releaseHandPose('right', delta);
			return;
		}
		const visibleSides = new Set(
			hands.filter((hand) => hand.landmarks.length >= 21).map(({ side }) => side),
		);
		for (const side of ['left', 'right'] as const) {
			if (visibleSides.has(side)) this.handTrackingLossSeconds[side] = 0;
			else this.releaseHandPose(side, delta);
		}
		this.currentVrm?.scene.updateMatrixWorld(true);
		this.camera.getWorldQuaternion(this.handCameraRotation);
		for (const trackedHand of hands) {
			const points = trackedHand.landmarks;
			if (points.length < 21) continue;
			const wrist = points[0];
			const indexMcp = points[5];
			const middleMcp = points[9];
			const littleMcp = points[17];
			const hand = humanoid.getNormalizedBoneNode(`${trackedHand.side}Hand` as VRMHumanBoneName);
			const indexBone = humanoid.getNormalizedBoneNode(
				`${trackedHand.side}IndexProximal` as VRMHumanBoneName,
			);
			const middleBone = humanoid.getNormalizedBoneNode(
				`${trackedHand.side}MiddleProximal` as VRMHumanBoneName,
			);
			const littleBone = humanoid.getNormalizedBoneNode(
				`${trackedHand.side}LittleProximal` as VRMHumanBoneName,
			);
			const restWorldRotation = this.handRestWorldRotations.get(trackedHand.side);
			const sourceBasis = this.handRestPalmBases.get(trackedHand.side);
			if (
				!wrist ||
				!indexMcp ||
				!middleMcp ||
				!littleMcp ||
				!hand ||
				!indexBone ||
				!middleBone ||
				!littleBone ||
				!restWorldRotation ||
				!sourceBasis
			)
				continue;

			this.handWidthAxis.set(
				indexMcp.x - littleMcp.x,
				littleMcp.y - indexMcp.y,
				littleMcp.z - indexMcp.z,
			);
			this.handForwardAxis.set(middleMcp.x - wrist.x, wrist.y - middleMcp.y, wrist.z - middleMcp.z);
			this.handWidthAxis.applyQuaternion(this.handCameraRotation).normalize();
			this.handForwardAxis.applyQuaternion(this.handCameraRotation);
			this.handForwardAxis.addScaledVector(
				this.handWidthAxis,
				-this.handForwardAxis.dot(this.handWidthAxis),
			);
			if (this.handWidthAxis.lengthSq() < 1e-6 || this.handForwardAxis.lengthSq() < 1e-6) continue;
			this.handForwardAxis.normalize();
			this.handNormalAxis.crossVectors(this.handWidthAxis, this.handForwardAxis).normalize();
			this.handTargetBasis.makeBasis(this.handWidthAxis, this.handForwardAxis, this.handNormalAxis);
			this.handLiveBasisInverse.copy(this.handTargetBasis).invert();
			this.handSourceBasisInverse.copy(sourceBasis).invert();
			this.handBasisRotation
				.setFromRotationMatrix(this.handTargetBasis.multiply(this.handSourceBasisInverse))
				.normalize();
			this.handWorldRotation.copy(restWorldRotation).premultiply(this.handBasisRotation);
			if (hand.parent) {
				hand.parent.getWorldQuaternion(this.handParentRotation);
				this.handLocalRotation
					.copy(this.handParentRotation)
					.invert()
					.multiply(this.handWorldRotation);
				hand.quaternion.copy(this.handLocalRotation);
				this.smoothTrackedHandBone(`${trackedHand.side}Hand` as VRMHumanBoneName, hand, delta);
			}
			this.currentVrm?.scene.updateMatrixWorld(true);
			hand.getWorldQuaternion(this.handCurrentWorldRotation);
			this.handRestWorldMatrix.makeRotationFromQuaternion(restWorldRotation).invert();
			this.handAvatarRestPalmBasis.copy(sourceBasis).premultiply(this.handRestWorldMatrix);
			this.handAvatarPalmBasis
				.makeRotationFromQuaternion(this.handCurrentWorldRotation)
				.multiply(this.handAvatarRestPalmBasis);

			this.applyTrackedFinger(trackedHand.side, 'Thumb', [2, 3, 4], 2, points, delta);
			this.applyTrackedFinger(trackedHand.side, 'Index', [5, 6, 7, 8], 3, points, delta);
			this.applyTrackedFinger(trackedHand.side, 'Middle', [9, 10, 11, 12], 3, points, delta);
			this.applyTrackedFinger(trackedHand.side, 'Ring', [13, 14, 15, 16], 3, points, delta);
			this.applyTrackedFinger(trackedHand.side, 'Little', [17, 18, 19, 20], 3, points, delta);
		}
	}

	private setPoseDirection(from: TrackingLandmark, to: TrackingLandmark): void {
		// Pose world coordinates use meters around the hip origin, avoiding image-scale
		// distortion when the creator moves closer to the webcam.
		this.armTargetDirection.set(to.x - from.x, from.y - to.y, from.z - to.z);
	}

	private applyIdleRotation(
		humanoid: NonNullable<VRM['humanoid']>,
		boneName: VrmIdleBoneName,
		offset: VrmIdleRotation,
		weight: number,
	): void {
		const node = humanoid.getNormalizedBoneNode(boneName as VRMHumanBoneName);
		const base = this.idleRestRotations.get(boneName);
		if (!node || !base) return;

		this.idleEuler.set(offset.x, offset.y, offset.z, 'XYZ');
		this.idleDeltaQuaternion.setFromEuler(this.idleEuler);
		this.idleTargetQuaternion.copy(base).multiply(this.idleDeltaQuaternion);
		node.quaternion.copy(base).slerp(this.idleTargetQuaternion, weight);
	}

	private animate = (): void => {
		if (this.isDisposed) return;

		this.animationFrameId = requestAnimationFrame(this.animate);
		const delta = this.clock.getDelta();
		const elapsed = this.clock.getElapsedTime();

		this.controls.update();

		if (this.currentVrm) {
			this.updateBlink(elapsed);
			this.updateIdlePose(elapsed);
			this.updateBonePoses();
			this.updateBoneHitReactions(elapsed);
			this.updatePoseTracking(delta);
			this.updateHandTrackingPose(delta);
			this.updateFaceTrackingPose();
			this.currentVrm.update(delta);
			this.updateBoneScales();
			this.currentVrm.scene.updateMatrixWorld(true);
		}
		this.updateSlime(elapsed);
		this.updateEmojiRain(delta, elapsed);
		for (let i = this.spawnedObjects.length - 1; i >= 0; i -= 1) {
			const item = this.spawnedObjects[i];
			const step = Math.min(delta, 0.04);
			item.velocity.y -= 4.8 * step;
			item.velocity.multiplyScalar(Math.exp(-item.drag * step));
			item.mesh.position.addScaledVector(item.velocity, step);
			item.mesh.rotation.x += item.spin.x * step;
			item.mesh.rotation.y += item.spin.y * step;
			item.mesh.rotation.z += item.spin.z * step;
			if (item.mesh.position.y < item.floorY) {
				item.mesh.position.y = item.floorY;
				item.velocity.y = Math.abs(item.velocity.y) * item.restitution;
				item.velocity.x *= 0.82;
				item.velocity.z *= 0.82;
				item.spin.multiplyScalar(0.78);
				if (item.velocity.y < 0.35) {
					item.velocity.y = 0;
					item.velocity.x *= 0.92;
					item.velocity.z *= 0.92;
				}
			}
			this.resolveAvatarCollision(item);
			if (item.mesh.position.x < -1.1 || item.mesh.position.x > 1.1) {
				item.mesh.position.x = THREE.MathUtils.clamp(item.mesh.position.x, -1.1, 1.1);
				item.velocity.x *= -0.58;
			}
			if (item.mesh.position.z < -0.7 || item.mesh.position.z > 0.7) {
				item.mesh.position.z = THREE.MathUtils.clamp(item.mesh.position.z, -0.7, 0.7);
				item.velocity.z *= -0.58;
			}
			if (elapsed >= item.expiresAt) {
				this.disposeSpawnedObject(item.mesh);
				this.spawnedObjects.splice(i, 1);
			}
		}
		this.resolveObjectCollisions();

		this.renderer.render(this.scene, this.camera);

		// Cálculo de FPS
		this.frameCount += 1;
		if (elapsed - this.lastFpsUpdateTime >= 1.0) {
			const fps = Math.round(this.frameCount / (elapsed - this.lastFpsUpdateTime));
			for (const cb of this.onFpsCallbacks) {
				cb(fps);
			}
			this.frameCount = 0;
			this.lastFpsUpdateTime = elapsed;
		}
	};

	public dispose(): void {
		this.isDisposed = true;
		if (this.animationFrameId !== null) {
			cancelAnimationFrame(this.animationFrameId);
			this.animationFrameId = null;
		}
		for (const item of this.spawnedObjects) {
			this.disposeSpawnedObject(item.mesh);
		}
		this.spawnedObjects = [];
		for (const item of this.emojiSprites) this.disposeEmojiSprite(item.sprite);
		this.emojiSprites = [];
		this.slimeActive = false;
		this.clearSlimeMesh();

		if (this.currentVrm) {
			this.scene.remove(this.currentVrm.scene);
			VRMUtils.deepDispose(this.currentVrm.scene);
			this.currentVrm = null;
		}
		this.idleRestRotations.clear();

		this.controls.dispose();
		this.renderer.dispose();
		this.onModelLoadedCallbacks.clear();
		this.onFpsCallbacks.clear();
	}
}
