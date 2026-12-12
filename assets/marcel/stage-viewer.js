import {
  AnimationMixer, Box3, DirectionalLight, HemisphereLight, LoopOnce, MathUtils,
  OrthographicCamera, Quaternion, Scene, SRGBColorSpace, Vector3,
  WebGLRenderer, AgXToneMapping,
} from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';

const required = ['Idle', 'Wave', 'Bow', 'March', 'Look Around', 'Hat Tip'];
const initialCamera = { yaw: .16, pitch: .13, zoom: 1 };
const lowestZoom = .88, highestZoom = 1.21;

function graphicsUnavailable() {
  const error = new Error('WebGL 2 is unavailable');
  error.name = 'MarcelWebGLUnavailable';
  return error;
}

export async function createViewer(options) {
  const { canvas, surface, light, onFinished, onContextLoss, onZoom, scheduleFrame, cancelFrame } = options;
  let renderer;
  try {
    const context = canvas.getContext('webgl2', {
      alpha: true, antialias: !light, powerPreference: 'low-power',
    });
    if (!context) throw graphicsUnavailable();
    renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: !light });
  } catch {
    throw graphicsUnavailable();
  }

  let gltf;
  try {
    const modelUrl = new URL(light ? './marcel-light.glb' : './marcel.glb', import.meta.url);
    gltf = await new GLTFLoader().loadAsync(modelUrl.href);
  } catch (error) {
    renderer.dispose();
    throw error;
  }

  const model = gltf.scene;
  const available = new Map(gltf.animations.map(clip => [clip.name, clip]));
  if (required.some(name => !available.has(name))) {
    releaseModel(model);
    renderer.dispose();
    throw new Error('The model is missing a stage animation');
  }

  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = AgXToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  scene.add(model);
  scene.add(new HemisphereLight(0xeee8f8, 0x74544a, 2.15));
  addLight(0xffdfb3, 3.1, -3, 5, 5);
  addLight(0xbccbf8, 1.52, 4, 3, 4);
  addLight(0xffc585, 3.0, 2, 5, -4);

  function addLight(color, intensity, x, y, z) {
    const light = new DirectionalLight(color, intensity);
    light.position.set(x, y, z);
    scene.add(light);
  }

  model.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(model);
  const target = bounds.getCenter(new Vector3());
  const modelHeight = bounds.max.y - bounds.min.y;
  const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 30);
  const cameraSettings = { ...initialCamera };
  const bones = new Map();
  const restingTransforms = [];
  model.traverse(object => {
    if (!object.isBone) return;
    const restRotation = object.getWorldQuaternion(new Quaternion());
    const transform = {
      object,
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
      scale: object.scale.clone(),
      axisX: new Vector3(1, 0, 0).applyQuaternion(restRotation.clone().invert()),
      axisY: new Vector3(0, 1, 0).applyQuaternion(restRotation.clone().invert()),
      axisZ: new Vector3(0, 0, 1).applyQuaternion(restRotation.clone().invert()),
    };
    bones.set(object.name.replace(/[^a-z]/gi, ''), transform);
    restingTransforms.push(transform);
  });

  const mixer = new AnimationMixer(model);
  const deltaRotation = new Quaternion();
  let visible = false;
  let disposed = false;
  let frame = 0;
  let lastTime = 0;
  let dirty = true;
  let allowPlayback = true;
  let playing = null;
  let finished = null;
  let lastWidth = 0;
  let lastHeight = 0;
  let slowFrames = 0;
  let renderScale = 1;

  mixer.addEventListener('finished', event => {
    if (event.action === playing?.action) finished = playing.name;
  });

  function schedule() {
    if (!disposed && visible && !frame && (dirty || playing && allowPlayback)) frame = scheduleFrame(draw);
  }

  function draw(now) {
    frame = 0;
    if (!visible || disposed) return;
    if (playing && allowPlayback) {
      const elapsed = lastTime ? now - lastTime : 0;
      if (elapsed && elapsed < (light ? 30 : 13) && !dirty) {
        schedule();
        return;
      }
      slowFrames = elapsed > 72 ? slowFrames + 1 : 0;
      if (slowFrames >= 6 && renderScale > .72) {
        renderScale *= .82;
        slowFrames = 0;
        sizeRenderer(lastWidth, lastHeight);
      }
      mixer.update(Math.min(elapsed / 1000, .25));
      lastTime = now;
      if (finished) {
        const name = finished;
        stopMotion();
        onFinished(name);
      }
    }
    dirty = false;
    renderer.render(scene, camera);
    schedule();
  }

  function repaint() { dirty = true; schedule(); }

  function syncCamera() {
    const { yaw, pitch, zoom } = cameraSettings;
    const distance = 8.2;
    camera.position.set(
      target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
      target.y + Math.sin(pitch) * distance,
      target.z + Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    camera.lookAt(target);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    repaint();
  }

  function sizeRenderer(width, height) {
    const pixelBudget = light ? 460000 : 940000;
    const ratio = Math.min(devicePixelRatio, light ? 1.28 : 1.65, Math.sqrt(pixelBudget / (width * height))) * renderScale;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
  }

  function resize() {
    const width = surface.clientWidth, height = surface.clientHeight;
    if (disposed || !width || !height || (width === lastWidth && height === lastHeight)) return;
    lastWidth = width;
    lastHeight = height;
    sizeRenderer(width, height);
    const halfHeight = modelHeight * .59;
    const halfWidth = halfHeight * width / height;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    syncCamera();
  }

  function zoomState() {
    onZoom({
      canZoomIn: cameraSettings.zoom < highestZoom - .001,
      canZoomOut: cameraSettings.zoom > lowestZoom + .001,
    });
  }

  function setVisible(value) {
    if (disposed || value === visible) return;
    visible = value;
    lastTime = 0;
    if (visible) repaint();
    else if (frame) {
      cancelFrame(frame);
      frame = 0;
    }
  }

  function setPlaybackAllowed(value) {
    if (allowPlayback === value) return;
    allowPlayback = value;
    lastTime = 0;
    if (value) schedule();
  }

  function restoreBones() {
    for (const rest of restingTransforms) {
      rest.object.position.copy(rest.position);
      rest.object.quaternion.copy(rest.quaternion);
      rest.object.scale.copy(rest.scale);
    }
  }

  function stopMotion() {
    mixer.stopAllAction();
    playing = finished = null;
    lastTime = 0;
    restoreBones();
  }

  function neutral() {
    stopMotion();
    repaint();
  }

  function play(name) {
    neutral();
    const clip = available.get(name);
    if (!clip) return;
    const action = mixer.clipAction(clip);
    action.reset().setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    playing = { action, name };
    repaint();
  }

  function joint(name, axis, value) {
    const rest = bones.get(name);
    if (!rest) return;
    deltaRotation.setFromAxisAngle(rest[axis], MathUtils.degToRad(value));
    rest.object.quaternion.copy(rest.quaternion).multiply(deltaRotation);
  }

  function pose(values) {
    stopMotion();
    joint('Head', 'axisY', values.head);
    joint('Torso', 'axisY', values.torso);
    for (const side of ['R', 'L']) {
      const arm = values[side];
      joint('Shoulder' + side, 'axisZ', arm.arm * (side === 'L' ? 1 : -1));
      joint('Elbow' + side, 'axisX', -arm.elbow);
      joint('Hand' + side, 'axisY', arm.wrist);
    }
    repaint();
  }

  const resizeObserver = 'ResizeObserver' in window ? new ResizeObserver(() => resize()) : null;
  resizeObserver?.observe(surface);
  if (!resizeObserver) window.addEventListener('resize', resize);

  function contextLost(event) {
    event.preventDefault();
    onContextLoss();
  }
  canvas.addEventListener('webglcontextlost', contextLost);

  function dispose() {
    disposed = true;
    if (frame) cancelFrame(frame);
    frame = 0;
    resizeObserver?.disconnect();
    if (!resizeObserver) window.removeEventListener('resize', resize);
    canvas.removeEventListener('webglcontextlost', contextLost);
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    releaseModel(model);
    renderer.dispose();
  }

  resize();
  zoomState();

  return {
    neutral, play, pose, resize, setVisible, setPlaybackAllowed, dispose,
    turn(yaw, pitch) {
      cameraSettings.yaw += yaw;
      cameraSettings.pitch = MathUtils.clamp(cameraSettings.pitch + pitch, -.12, .44);
      syncCamera();
    },
    zoomBy(amount) {
      cameraSettings.zoom = MathUtils.clamp(cameraSettings.zoom + amount, lowestZoom, highestZoom);
      zoomState();
      syncCamera();
    },
    resetCamera() {
      Object.assign(cameraSettings, initialCamera);
      zoomState();
      syncCamera();
    },
  };
}

function releaseModel(model) {
  const geometries = new Set(), textures = new Set(), materials = new Set(), images = new Set();
  model.traverse(object => {
    if (object.geometry) geometries.add(object.geometry);
    if (!object.material) return;
    for (const material of [].concat(object.material)) {
      materials.add(material);
      for (const item of Object.values(material)) if (item?.isTexture) textures.add(item);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) {
    if (texture.image?.close) images.add(texture.image);
    texture.dispose();
  }
  for (const material of materials) material.dispose();
  for (const image of images) image.close();
}

