// Blending aditif untuk canvas WebGL transparan di atas video kamera.
// AdditiveBlending bawaan juga MENAMBAH alfa tujuan, sehingga di canvas transparan
// partikel yang memudar meninggalkan bintik gelap buram di atas video. Di sini warna
// ditambahkan tetapi alfa tujuan dibiarkan, jadi cahaya "menyala" di atas kamera.
import { AddEquation, CustomBlending, OneFactor, SrcAlphaFactor, ZeroFactor, type Material } from 'three';

export function glowBlend<T extends Material>(m: T): T {
  m.blending = CustomBlending;
  m.blendEquation = AddEquation;
  m.blendSrc = SrcAlphaFactor;
  m.blendDst = OneFactor;
  m.blendEquationAlpha = AddEquation;
  m.blendSrcAlpha = ZeroFactor;
  m.blendDstAlpha = OneFactor;
  m.transparent = true;
  m.depthWrite = false;
  return m;
}
