const base = require('./electron-builder.v2.cjs');
module.exports = {
  ...base, appId:'io.github.teo-nex.canvastty.roulette',productName:'CanvasTTY Roulette',
  extraMetadata:{name:'canvastty-roulette',productName:'CanvasTTY Roulette',version:'2.0.0'},
  directories:{...base.directories,output:'release/roulette'},
  protocols:[],extraResources:[...base.extraResources, {from:'roulette-profile',to:'roulette-profile'}]
};
