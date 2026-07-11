import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';

export default {
  input: 'src/cesium-tool-measure.js',
  output: {
    file: 'dist/cesium-tool-measure.js',
    format: 'iife',
    name: 'CesiumToolMeasure',
    exports: 'named',
    globals: {
      cesium: 'Cesium',
      '@bimangle/cesium-ui': 'CesiumUI'
    }
  },
  external: ['cesium', '@bimangle/cesium-ui'],
  plugins: [resolve(), commonjs()]
};
