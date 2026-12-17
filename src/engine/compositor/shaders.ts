/**
 * The compositor draws a whole frame in one fragment pass: background, window shadow, the recording with
 * rounded corners and its blurred regions, the camera bubble with its own shadow. Every shape is a signed distance field in output
 * pixels, so edges are anti-aliased at any size and nothing needs a second render target.
 */

export const VERTEX_SHADER = /* glsl */ `#version 300 es
// One triangle that covers the viewport; v_px is the pixel position with the origin at the top left.
uniform vec2 u_output;
out vec2 v_px;
void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_px = vec2(corner.x, 1.0 - corner.y) * u_output;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER = /* glsl */ `#version 300 es
precision highp float;

in vec2 v_px;
out vec4 outColor;

uniform vec2 u_output;
// The part of the frame to show, in output pixels (x, y, width, height): the zoom. The camera bubble is not zoomed.
uniform vec4 u_view;

// Background: 0 gradient, 1 solid, 2 image, 3 blurred recording.
uniform int u_bgKind;
uniform vec3 u_from;
uniform vec3 u_to;
uniform float u_angle;
uniform sampler2D u_bgImage;
uniform vec4 u_bgRect;
uniform float u_blurLod;

uniform sampler2D u_screen;
uniform bool u_hasScreen;
uniform vec4 u_window;
uniform float u_radius;
uniform float u_shadowBlur;
uniform float u_shadowOffset;
uniform float u_shadowOpacity;

// The cursor: the recorded one painted out (a box in screen texture coordinates), a smooth one drawn on top
// from a sprite (its rectangle in output pixels), and a ring where it clicked (centre, radius, strength).
uniform bool u_hide;
uniform vec4 u_hideBox;
uniform bool u_hasCursor;
uniform sampler2D u_cursor;
uniform vec4 u_cursorRect;
uniform vec4 u_click;

// Smart Blur: regions of the recording (boxes in screen texture coordinates) to blur or pixelate. Mode x: 0
// blur, 1 pixelate; y: the size of the effect as a fraction of the recording's height.
#define MAX_BLURS 8
uniform int u_blurCount;
uniform vec4 u_blurBox[MAX_BLURS];
uniform vec2 u_blurMode[MAX_BLURS];

uniform sampler2D u_camera;
uniform bool u_hasCamera;
uniform vec4 u_cam;
uniform float u_camRadius;
uniform vec4 u_camCrop;
// Width of the ring around the bubble in output pixels; 0 draws none.
uniform float u_camRing;

float sdRoundRect(vec2 p, vec4 rect, float r) {
  vec2 halfSize = rect.zw * 0.5;
  vec2 q = abs(p - (rect.xy + halfSize)) - halfSize + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

// Soft falloff for a shadow at distance d outside a shape; 1 inside, 0 far away.
float shadowFalloff(float d, float blur) {
  float t = clamp(d / max(blur, 1.0), 0.0, 1.0);
  return (1.0 - t) * (1.0 - t) * (1.0 - t * 0.5);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 srgbToLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 linearToSrgb(vec3 c) { return pow(c, vec3(1.0 / 2.2)); }

// A redacted region: pixelated cells hold the average of their area (a mip level of the cell's size), the
// blur is a ring of taps at a coarse mip level. Both are sized after the recording, so the preview and the
// export look the same at every output size, and nothing of the text inside survives.
vec3 redact(vec2 uv, int i) {
  vec2 tex = vec2(textureSize(u_screen, 0));
  float size = u_blurMode[i].y * tex.y;
  if (u_blurMode[i].x > 0.5) {
    vec2 cell = vec2(size) / tex;
    vec2 centre = (floor(uv / cell) + 0.5) * cell;
    return textureLod(u_screen, centre, log2(max(size, 1.0))).rgb;
  }
  float lod = log2(max(size * 0.5, 1.0));
  vec2 r = vec2(size * 0.5) / tex;
  vec3 sum = textureLod(u_screen, uv, lod).rgb;
  for (int k = 0; k < 8; k++) {
    float a = float(k) * 0.7853982;
    sum += textureLod(u_screen, uv + vec2(cos(a), sin(a)) * r, lod).rgb;
  }
  return sum / 9.0;
}

// The recording at a texture coordinate; inside the hide box, a patch blended from the box's four edges, which
// on flat UI is invisible and on text reads as a soft smudge under the drawn cursor.
vec3 screenAt(vec2 uv) {
  for (int i = 0; i < MAX_BLURS; i++) {
    if (i >= u_blurCount) break;
    vec4 b = u_blurBox[i];
    if (all(greaterThanEqual(uv, b.xy)) && all(lessThanEqual(uv, b.xy + b.zw))) return redact(uv, i);
  }
  if (u_hide && all(greaterThan(uv, u_hideBox.xy)) && all(lessThan(uv, u_hideBox.xy + u_hideBox.zw))) {
    vec2 a = u_hideBox.xy;
    vec2 b = u_hideBox.xy + u_hideBox.zw;
    vec2 f = (uv - a) / u_hideBox.zw;
    vec3 left = texture(u_screen, vec2(a.x, uv.y)).rgb;
    vec3 right = texture(u_screen, vec2(b.x, uv.y)).rgb;
    vec3 top = texture(u_screen, vec2(uv.x, a.y)).rgb;
    vec3 bottom = texture(u_screen, vec2(uv.x, b.y)).rgb;
    return 0.5 * mix(left, right, f.x) + 0.5 * mix(top, bottom, f.y);
  }
  return texture(u_screen, uv).rgb;
}

vec3 background(vec2 p) {
  if (u_bgKind == 1) return u_from;
  if (u_bgKind == 2) {
    return texture(u_bgImage, (p - u_bgRect.xy) / u_bgRect.zw).rgb;
  }
  if (u_bgKind == 3) {
    if (!u_hasScreen) return vec3(0.06);
    vec2 uv = (p - u_bgRect.xy) / u_bgRect.zw;
    // A few taps at a coarse mip level read as a smooth blur at a fraction of the cost of a real one.
    vec2 texel = exp2(u_blurLod) / vec2(textureSize(u_screen, 0));
    vec3 sum = vec3(0.0);
    for (int i = -1; i <= 1; i++) {
      for (int j = -1; j <= 1; j++) {
        sum += textureLod(u_screen, uv + vec2(float(i), float(j)) * texel, u_blurLod).rgb;
      }
    }
    return sum / 9.0 * 0.82;
  }
  // Linear gradient with the CSS angle convention (0 points up), mixed in linear light so it does not go grey.
  vec2 dir = vec2(sin(u_angle), -cos(u_angle));
  float len = abs(u_output.x * dir.x) + abs(u_output.y * dir.y);
  float t = clamp(dot(p - u_output * 0.5, dir) / len + 0.5, 0.0, 1.0);
  return linearToSrgb(mix(srgbToLinear(u_from), srgbToLinear(u_to), t));
}

void main() {
  vec2 p = u_view.xy + v_px / u_output * u_view.zw;
  vec3 color = background(p);

  // Window shadow, then the window.
  if (u_shadowOpacity > 0.0) {
    float d = sdRoundRect(p - vec2(0.0, u_shadowOffset), u_window, u_radius);
    color *= 1.0 - u_shadowOpacity * shadowFalloff(d, u_shadowBlur);
  }
  float dw = sdRoundRect(p, u_window, u_radius);
  float aw = clamp(0.5 - dw, 0.0, 1.0);
  if (aw > 0.0) {
    vec3 screenColor = u_hasScreen ? screenAt((p - u_window.xy) / u_window.zw) : vec3(0.0);
    color = mix(color, screenColor, aw);
  }

  // Click ring, then the cursor: both part of the scene, so they zoom with it.
  if (u_click.w > 0.0) {
    float d = abs(length(p - u_click.xy) - u_click.z);
    float ring = clamp(1.0 - d / max(1.0, u_click.z * 0.18), 0.0, 1.0);
    float inside = step(length(p - u_click.xy), u_click.z) * 0.18;
    color = mix(color, vec3(1.0, 0.37, 0.48), clamp(ring + inside, 0.0, 1.0) * u_click.w);
  }
  if (u_hasCursor) {
    vec2 local = (p - u_cursorRect.xy) / u_cursorRect.zw;
    if (all(greaterThanEqual(local, vec2(0.0))) && all(lessThanEqual(local, vec2(1.0)))) {
      vec4 c = texture(u_cursor, local);
      color = mix(color, c.rgb, c.a);
    }
  }

  // Camera bubble with a small shadow, its ring in the signature colours and a hairline edge.
  if (u_hasCamera) {
    p = v_px;
    float side = u_cam.z;
    float dc = sdRoundRect(p, u_cam, u_camRadius);
    float camShadow = shadowFalloff(sdRoundRect(p - vec2(0.0, side * 0.03), u_cam, u_camRadius) - u_camRing, side * 0.12);
    color *= 1.0 - 0.35 * camShadow;
    if (u_camRing > 0.0) {
      float ar = clamp(0.5 - (dc - u_camRing), 0.0, 1.0);
      if (ar > 0.0) {
        vec2 centre = u_cam.xy + u_cam.zw * 0.5;
        // Coral at the top left, through pink, to violet at the bottom right.
        float k = clamp(0.5 + 0.5 * dot(normalize(p - centre + vec2(1e-4)), vec2(0.7071, 0.7071)), 0.0, 1.0);
        vec3 ringColor = k < 0.5
          ? mix(vec3(1.0, 0.478, 0.349), vec3(1.0, 0.369, 0.478), k * 2.0)
          : mix(vec3(1.0, 0.369, 0.478), vec3(0.608, 0.42, 1.0), k * 2.0 - 1.0);
        color = mix(color, ringColor, ar);
      }
    }
    float ac = clamp(0.5 - dc, 0.0, 1.0);
    if (ac > 0.0) {
      vec2 local = (p - u_cam.xy) / u_cam.zw;
      // Mirrored, like a mirror: people expect to see themselves that way.
      local.x = 1.0 - local.x;
      vec3 camColor = texture(u_camera, u_camCrop.xy + local * u_camCrop.zw).rgb;
      float edge = clamp(1.0 - abs(dc + 1.0) / 1.5, 0.0, 1.0);
      camColor = mix(camColor, vec3(1.0), edge * 0.35);
      color = mix(color, camColor, ac);
    }
  }

  // Dither to hide banding in smooth gradients and shadows (one 8-bit step at most).
  color += (hash(v_px) - 0.5) / 255.0;
  outColor = vec4(color, 1.0);
}
`;
