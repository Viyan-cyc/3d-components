const original={
  "formatVersion": 1,
  "design": {
    "theme": "light",
    "themes": {
      "light": {
        "ground": "#EFF2F6",
        "road": "#EAEDF1",
        "roadOutline": "#EFF2F6",
        "roadOutlineWidth": 0,
        "water": "#CEE3FD",
        "green": "#86EA61",
        "greenParkOpacity": 0.5,
        "greenWoodOpacity": 0.49,
        "greenGrassOpacity": 0.28,
        "greenOtherOpacity": 0.42,
        "districts": false,
        "placeColor": "#C2C2C2",
        "roadMajorColor": "#9E9E9E",
        "roadMinorColor": "#999999",
        "roadLabelDensity": 0.05,
        "labelHalo": "#FFFFFF",
        "labelSize": 0.65,
        "skyColor": "#C2E3FF",
        "road3DDarken": 0.05,
        "building": "#FFFFFF",
        "buildingGlow": 1,
        "buildingShadeStrength": 0.2,
        "buildingGradient": 0.35,
        "buildingTopLight": 1,
        "buildingBottomLight": 1,
        "buildingFillLight": 1,
        "buildingEdgeShadow": 1,
        "lightColor": "#FFFFFF",
        "intensity": 0,
        "azimuth": 164,
        "altitude": 45,
        "pearlColor": "#FFFFFF",
        "pearlBrightness": 4,
        "pearlGlow": 0.02,
        "pearlRoughness": 0.92,
        "pearlFillLight": 0,
        "pearlLightMatch": 1,
        "shadow": true,
        "shadowColor": "#777A7E",
        "shadowStrength": 0.04,
        "shadowRange": 3.35,
        "shadowSoftness": 0
      },
      "dark": {
        "ground": "#2B2B2B",
        "road": "#34383C",
        "roadOutline": "#34383C",
        "roadOutlineWidth": 0,
        "water": "#384657",
        "green": "#689556",
        "greenParkOpacity": 0.5,
        "greenWoodOpacity": 0.49,
        "greenGrassOpacity": 0.28,
        "greenOtherOpacity": 0.42,
        "districts": false,
        "placeColor": "#A6A6A6",
        "roadMajorColor": "#8F8F8F",
        "roadMinorColor": "#5C5C5C",
        "roadLabelDensity": 0.05,
        "labelHalo": "#4F4F4F",
        "labelSize": 0.65,
        "skyColor": "#396184",
        "road3DDarken": 0.05,
        "building": "#2B2D31",
        "buildingGlow": 0.5,
        "buildingShadeStrength": 0.71,
        "buildingGradient": 0.28,
        "buildingTopLight": 0.9,
        "buildingBottomLight": 0.85,
        "buildingFillLight": 0.65,
        "buildingEdgeShadow": 0.5,
        "lightColor": "#FFFFFF",
        "intensity": 0,
        "azimuth": 164,
        "altitude": 45,
        "pearlColor": "#2B2D31",
        "pearlBrightness": 4,
        "pearlGlow": 1,
        "pearlRoughness": 1,
        "pearlFillLight": -1,
        "pearlLightMatch": 1,
        "shadow": true,
        "shadowColor": "#3C3F44",
        "shadowStrength": 0.04,
        "shadowRange": 3.35,
        "shadowSoftness": 0
      }
    },
    "outside": {
      "enabled": false,
      "borderEnabled": true,
      "themes": {
        "light": {
          "groundColor": "#F6F8FA",
          "roadColor": "#F2F4F7",
          "roadOutlineColor": "#F2F4F7",
          "waterColor": "#E6EFFC",
          "greenColor": "#DEF2D9",
          "buildingColor": "#FFFFFF",
          "placeColor": "#C9C9C9",
          "roadMajorColor": "#C9C9C9",
          "roadMinorColor": "#C9C9C9",
          "labelHaloColor": "#FFFFFF",
          "roadOutlineWidth": 0,
          "greenOpacity": 0.5,
          "labelOpacity": 0.75,
          "borderColor": "#9AC2F5",
          "borderWidth": 2,
          "borderOpacity": 1
        },
        "dark": {
          "groundColor": "#191919",
          "roadColor": "#1C1C1C",
          "roadOutlineColor": "#292C30",
          "waterColor": "#27282B",
          "greenColor": "#2F322F",
          "buildingColor": "#25282D",
          "placeColor": "#393939",
          "roadMajorColor": "#393939",
          "roadMinorColor": "#393939",
          "labelHaloColor": "#191919",
          "roadOutlineWidth": 0,
          "greenOpacity": 0.5,
          "labelOpacity": 1,
          "borderColor": "#595959",
          "borderWidth": 2.5,
          "borderOpacity": 0.85
        }
      }
    }
  },
  "project": {
    "styleUrl": "https://tiles.openfreemap.org/styles/liberty",
    "dataMode": "online-map",
    "landmarks": [
      "oriental-pearl",
      "halic-surroundings"
    ],
    "boundary": null,
    "boundaryLabel": null
  },
  "view": {
    "center": [
      121.49517,
      31.24194
    ],
    "zoom": 16,
    "bearing": -15,
    "mode": "3d",
    "pitch3d": 45
  },
  "performance": {
    "maxRoundedBuildings": 800,
    "maxShadowParts": 1600,
    "compositeFramesPerSide": 2,
    "maxPixelRatio": 2
  }
}
;
const controls=[
  {
    "pointer": "/design/themes/light/ground",
    "field": "ground",
    "theme": "light",
    "label": "地面",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/road",
    "field": "road",
    "theme": "light",
    "label": "道路",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/roadOutline",
    "field": "roadOutline",
    "theme": "light",
    "label": "道路描边",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/roadOutlineWidth",
    "field": "roadOutlineWidth",
    "theme": "light",
    "label": "道路描边倍率",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 2.0,
    "step": 0.05
  },
  {
    "pointer": "/design/themes/light/water",
    "field": "water",
    "theme": "light",
    "label": "水域",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/green",
    "field": "green",
    "theme": "light",
    "label": "绿地",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/greenParkOpacity",
    "field": "greenParkOpacity",
    "theme": "light",
    "label": "公园不透明度",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/greenWoodOpacity",
    "field": "greenWoodOpacity",
    "theme": "light",
    "label": "林地不透明度",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/greenGrassOpacity",
    "field": "greenGrassOpacity",
    "theme": "light",
    "label": "草地不透明度",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/greenOtherOpacity",
    "field": "greenOtherOpacity",
    "theme": "light",
    "label": "其他绿地不透明度",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/districts",
    "field": "districts",
    "theme": "light",
    "label": "区界线",
    "type": "boolean",
    "group": "二维样式",
    "unit": "开关",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/placeColor",
    "field": "placeColor",
    "theme": "light",
    "label": "行政文字",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/roadMajorColor",
    "field": "roadMajorColor",
    "theme": "light",
    "label": "主路文字",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/roadMinorColor",
    "field": "roadMinorColor",
    "theme": "light",
    "label": "次路文字",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/labelHalo",
    "field": "labelHalo",
    "theme": "light",
    "label": "文字描边",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/labelSize",
    "field": "labelSize",
    "theme": "light",
    "label": "字号倍率",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.6,
    "maximum": 1.8,
    "step": 0.05
  },
  {
    "pointer": "/design/themes/light/roadLabelDensity",
    "field": "roadLabelDensity",
    "theme": "light",
    "label": "道路文字密度",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/skyColor",
    "field": "skyColor",
    "theme": "light",
    "label": "天空",
    "type": "color",
    "group": "三维与投影",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/road3DDarken",
    "field": "road3DDarken",
    "theme": "light",
    "label": "3D道路加深",
    "type": "number",
    "group": "三维与投影",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/building",
    "field": "building",
    "theme": "light",
    "label": "建筑基色",
    "type": "color",
    "group": "三维与投影",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/buildingGlow",
    "field": "buildingGlow",
    "theme": "light",
    "label": "建筑白色混合",
    "type": "number",
    "group": "三维与投影",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/lightColor",
    "field": "lightColor",
    "theme": "light",
    "label": "光照颜色",
    "type": "color",
    "group": "三维与投影",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/azimuth",
    "field": "azimuth",
    "theme": "light",
    "label": "光照方位",
    "type": "number",
    "group": "三维与投影",
    "unit": "度",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 360.0,
    "step": 1.0
  },
  {
    "pointer": "/design/themes/light/altitude",
    "field": "altitude",
    "theme": "light",
    "label": "光照高度",
    "type": "number",
    "group": "三维与投影",
    "unit": "度",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 90.0,
    "step": 1.0
  },
  {
    "pointer": "/design/themes/light/shadow",
    "field": "shadow",
    "theme": "light",
    "label": "建筑投影",
    "type": "boolean",
    "group": "三维与投影",
    "unit": "开关",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/shadowColor",
    "field": "shadowColor",
    "theme": "light",
    "label": "投影颜色",
    "type": "color",
    "group": "三维与投影",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/shadowStrength",
    "field": "shadowStrength",
    "theme": "light",
    "label": "投影不透明度",
    "type": "number",
    "group": "三维与投影",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/shadowRange",
    "field": "shadowRange",
    "theme": "light",
    "label": "投影范围倍率",
    "type": "number",
    "group": "三维与投影",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.5,
    "maximum": 4.0,
    "step": 0.05
  },
  {
    "pointer": "/design/themes/dark/ground",
    "field": "ground",
    "theme": "dark",
    "label": "地面",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/road",
    "field": "road",
    "theme": "dark",
    "label": "道路",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/roadOutline",
    "field": "roadOutline",
    "theme": "dark",
    "label": "道路描边",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/roadOutlineWidth",
    "field": "roadOutlineWidth",
    "theme": "dark",
    "label": "道路描边倍率",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 2.0,
    "step": 0.05
  },
  {
    "pointer": "/design/themes/dark/water",
    "field": "water",
    "theme": "dark",
    "label": "水域",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/green",
    "field": "green",
    "theme": "dark",
    "label": "绿地",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/greenParkOpacity",
    "field": "greenParkOpacity",
    "theme": "dark",
    "label": "公园不透明度",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/greenWoodOpacity",
    "field": "greenWoodOpacity",
    "theme": "dark",
    "label": "林地不透明度",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/greenGrassOpacity",
    "field": "greenGrassOpacity",
    "theme": "dark",
    "label": "草地不透明度",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/greenOtherOpacity",
    "field": "greenOtherOpacity",
    "theme": "dark",
    "label": "其他绿地不透明度",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/districts",
    "field": "districts",
    "theme": "dark",
    "label": "区界线",
    "type": "boolean",
    "group": "二维样式",
    "unit": "开关",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/placeColor",
    "field": "placeColor",
    "theme": "dark",
    "label": "行政文字",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/roadMajorColor",
    "field": "roadMajorColor",
    "theme": "dark",
    "label": "主路文字",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/roadMinorColor",
    "field": "roadMinorColor",
    "theme": "dark",
    "label": "次路文字",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/labelHalo",
    "field": "labelHalo",
    "theme": "dark",
    "label": "文字描边",
    "type": "color",
    "group": "二维样式",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/labelSize",
    "field": "labelSize",
    "theme": "dark",
    "label": "字号倍率",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.6,
    "maximum": 1.8,
    "step": 0.05
  },
  {
    "pointer": "/design/themes/dark/roadLabelDensity",
    "field": "roadLabelDensity",
    "theme": "dark",
    "label": "道路文字密度",
    "type": "number",
    "group": "二维样式",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/skyColor",
    "field": "skyColor",
    "theme": "dark",
    "label": "天空",
    "type": "color",
    "group": "三维与投影",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/road3DDarken",
    "field": "road3DDarken",
    "theme": "dark",
    "label": "3D道路加深",
    "type": "number",
    "group": "三维与投影",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/building",
    "field": "building",
    "theme": "dark",
    "label": "建筑基色",
    "type": "color",
    "group": "三维与投影",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/buildingGlow",
    "field": "buildingGlow",
    "theme": "dark",
    "label": "建筑白色混合",
    "type": "number",
    "group": "三维与投影",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/lightColor",
    "field": "lightColor",
    "theme": "dark",
    "label": "光照颜色",
    "type": "color",
    "group": "三维与投影",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/azimuth",
    "field": "azimuth",
    "theme": "dark",
    "label": "光照方位",
    "type": "number",
    "group": "三维与投影",
    "unit": "度",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 360.0,
    "step": 1.0
  },
  {
    "pointer": "/design/themes/dark/altitude",
    "field": "altitude",
    "theme": "dark",
    "label": "光照高度",
    "type": "number",
    "group": "三维与投影",
    "unit": "度",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 90.0,
    "step": 1.0
  },
  {
    "pointer": "/design/themes/dark/shadow",
    "field": "shadow",
    "theme": "dark",
    "label": "建筑投影",
    "type": "boolean",
    "group": "三维与投影",
    "unit": "开关",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/shadowColor",
    "field": "shadowColor",
    "theme": "dark",
    "label": "投影颜色",
    "type": "color",
    "group": "三维与投影",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/shadowStrength",
    "field": "shadowStrength",
    "theme": "dark",
    "label": "投影不透明度",
    "type": "number",
    "group": "三维与投影",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/shadowRange",
    "field": "shadowRange",
    "theme": "dark",
    "label": "投影范围倍率",
    "type": "number",
    "group": "三维与投影",
    "unit": "倍率/比例",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.5,
    "maximum": 4.0,
    "step": 0.05
  },
  {
    "pointer": "/design/themes/light/buildingShadeStrength",
    "field": "buildingShadeStrength",
    "theme": "light",
    "label": "暗面强度",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/buildingGradient",
    "field": "buildingGradient",
    "theme": "light",
    "label": "暗面上下渐变",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/buildingTopLight",
    "field": "buildingTopLight",
    "theme": "light",
    "label": "顶部光照",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/buildingBottomLight",
    "field": "buildingBottomLight",
    "theme": "light",
    "label": "底部补光",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/buildingFillLight",
    "field": "buildingFillLight",
    "theme": "light",
    "label": "暗面补光",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/buildingEdgeShadow",
    "field": "buildingEdgeShadow",
    "theme": "light",
    "label": "建筑层次",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/intensity",
    "field": "intensity",
    "theme": "light",
    "label": "整体对比",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/pearlColor",
    "field": "pearlColor",
    "theme": "light",
    "label": "地标颜色",
    "type": "color",
    "group": "地标",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    }
  },
  {
    "pointer": "/design/themes/light/pearlBrightness",
    "field": "pearlBrightness",
    "theme": "light",
    "label": "地标亮度",
    "type": "number",
    "group": "地标",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 4.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/pearlGlow",
    "field": "pearlGlow",
    "theme": "light",
    "label": "地标发光",
    "type": "number",
    "group": "地标",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/pearlRoughness",
    "field": "pearlRoughness",
    "theme": "light",
    "label": "地标粗糙度",
    "type": "number",
    "group": "地标",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.35,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/pearlFillLight",
    "field": "pearlFillLight",
    "theme": "light",
    "label": "地标暗部补光",
    "type": "number",
    "group": "地标",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": -1.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/pearlLightMatch",
    "field": "pearlLightMatch",
    "theme": "light",
    "label": "普通建筑光影同步",
    "type": "number",
    "group": "地标",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/light/shadowSoftness",
    "field": "shadowSoftness",
    "theme": "light",
    "label": "投影虚化",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "light"
      ]
    },
    "minimum": 0.0,
    "maximum": 2.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/buildingShadeStrength",
    "field": "buildingShadeStrength",
    "theme": "dark",
    "label": "暗面强度",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/buildingGradient",
    "field": "buildingGradient",
    "theme": "dark",
    "label": "暗面上下渐变",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/buildingTopLight",
    "field": "buildingTopLight",
    "theme": "dark",
    "label": "顶部光照",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/buildingBottomLight",
    "field": "buildingBottomLight",
    "theme": "dark",
    "label": "底部补光",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/buildingFillLight",
    "field": "buildingFillLight",
    "theme": "dark",
    "label": "暗面补光",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/buildingEdgeShadow",
    "field": "buildingEdgeShadow",
    "theme": "dark",
    "label": "建筑层次",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/intensity",
    "field": "intensity",
    "theme": "dark",
    "label": "整体对比",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/pearlColor",
    "field": "pearlColor",
    "theme": "dark",
    "label": "地标颜色",
    "type": "color",
    "group": "地标",
    "unit": "sRGB #RRGGBB",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    }
  },
  {
    "pointer": "/design/themes/dark/pearlBrightness",
    "field": "pearlBrightness",
    "theme": "dark",
    "label": "地标亮度",
    "type": "number",
    "group": "地标",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 4.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/pearlGlow",
    "field": "pearlGlow",
    "theme": "dark",
    "label": "地标发光",
    "type": "number",
    "group": "地标",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/pearlRoughness",
    "field": "pearlRoughness",
    "theme": "dark",
    "label": "地标粗糙度",
    "type": "number",
    "group": "地标",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.35,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/pearlFillLight",
    "field": "pearlFillLight",
    "theme": "dark",
    "label": "地标暗部补光",
    "type": "number",
    "group": "地标",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": -1.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/pearlLightMatch",
    "field": "pearlLightMatch",
    "theme": "dark",
    "label": "普通建筑光影同步",
    "type": "number",
    "group": "地标",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 1.0,
    "step": 0.01
  },
  {
    "pointer": "/design/themes/dark/shadowSoftness",
    "field": "shadowSoftness",
    "theme": "dark",
    "label": "投影虚化",
    "type": "number",
    "group": "三维光影",
    "unit": "ratio",
    "visibleWhen": {
      "equals": [
        "/design/theme",
        "dark"
      ]
    },
    "minimum": 0.0,
    "maximum": 2.0,
    "step": 0.01
  }
]
;
export const DEFAULT=structuredClone(original),CONTROLS=controls;
export function check(ok,message){if(!ok)throw Error(message);}
export function canonical(x){if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';if(x&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';return JSON.stringify(x);}
export function validatePreset(x){
 check(x&&x.formatVersion===1,'不支持的参数格式');check(canonical(Object.keys(x).sort())===canonical(Object.keys(DEFAULT).sort()),'参数分区不支持');
 check(['light','dark'].includes(x.design?.theme),'主题无效');check(canonical(Object.keys(x.design).sort())===canonical(['outside','theme','themes']),'设计字段无效');
 check(canonical(Object.keys(x.design.themes).sort())===canonical(['dark','light']),'主题组无效');
 for(const theme of ['light','dark']){const values=x.design.themes[theme];check(values&&canonical(Object.keys(values).sort())===canonical(Object.keys(DEFAULT.design.themes[theme]).sort()),'主题字段缺失或多余');for(const [key,value] of Object.entries(values)){const c=controls.find(c=>c.field===key&&c.theme===theme);if(!c){check(value===DEFAULT.design.themes[theme][key],key+'为未实现来源参数，不接受覆盖');continue;}if(c.type==='color')check(typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value),key+'颜色无效');else if(c.type==='boolean')check(typeof value==='boolean',key+'应为开关');else check(Number.isFinite(value)&&value>=c.minimum&&value<=c.maximum,key+'超出范围');}}
 check(x.project?.dataMode==='online-map'&&Array.isArray(x.project.landmarks)&&new Set(x.project.landmarks).size===x.project.landmarks.length&&x.project.landmarks.every(v=>['oriental-pearl','halic-surroundings'].includes(v)),'项目地标不支持');
 const out=x.design.outside;check(out&&canonical(Object.keys(out).sort())===canonical(['borderEnabled','enabled','themes'])&&typeof out.enabled==='boolean'&&typeof out.borderEnabled==='boolean','范围外配置无效');check(canonical(Object.keys(out.themes).sort())===canonical(['dark','light']),'范围外主题无效');
 for(const theme of ['light','dark']){const values=out.themes[theme];check(canonical(Object.keys(values).sort())===canonical(Object.keys(DEFAULT.design.outside.themes[theme]).sort()),'范围外字段无效');for(const [key,value] of Object.entries(values)){if(key.endsWith('Color'))check(typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value),key+'颜色无效');else check(Number.isFinite(value)&&value>=0&&value<=(key==='borderWidth'?20:key==='roadOutlineWidth'?3:1),key+'范围无效');}}
 validateBoundary(x.project.boundary);check(x.project.boundaryLabel===null||typeof x.project.boundaryLabel==='string'&&x.project.boundaryLabel.length<=120,'边界来源标注无效');check(!out.enabled||x.project.boundary&&x.project.boundaryLabel,'启用范围外需边界及来源标注');
 check(x.project.styleUrl==='https://tiles.openfreemap.org/styles/liberty','当前候选仅支持登记的Liberty在线底图');
 check(canonical(Object.keys(x.project).sort())===canonical(Object.keys(DEFAULT.project).sort()),'项目字段不支持');
 const v=x.view;check(v&&canonical(Object.keys(v).sort())===canonical(Object.keys(DEFAULT.view).sort()),'取景字段无效');check(Array.isArray(v.center)&&v.center.length===2&&v.center.every(Number.isFinite)&&Math.abs(v.center[0])<=180&&Math.abs(v.center[1])<=80,'中心坐标无效');check(Number.isFinite(v.zoom)&&v.zoom>=2&&v.zoom<=19&&Number.isFinite(v.bearing)&&Math.abs(v.bearing)<=180,'缩放或方位无效');check(['2d','3d'].includes(v.mode)&&Number.isFinite(v.pitch3d)&&v.pitch3d>=0&&v.pitch3d<=75,'俯仰无效');
 check(canonical(x.performance)===canonical(DEFAULT.performance),'当前候选不接受性能预算覆盖');return structuredClone(x);
}
export function growth(zoom){const t=Math.min(1,Math.max(0,(zoom-15)/1.35));let a=0,b=1;for(let i=0;i<18;i++){const u=(a+b)/2;const x=3*(1-u)**2*u*.22+3*(1-u)*u*u*.36+u**3;if(x<t)a=u;else b=u;}const u=(a+b)/2;return zoom<15?0:.08+.92*(3*(1-u)**2*u*.61+3*(1-u)*u*u+u**3);}
export function mix(hex,other,amount){return '#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*(1-amount)+parseInt(other.slice(i,i+2),16)*amount).toString(16).padStart(2,'0')).join('');}

export function validateBoundary(b){if(b===null)return;check(b&&['Polygon','MultiPolygon'].includes(b.type)&&Array.isArray(b.coordinates),'边界需Polygon/MultiPolygon');const polys=b.type==='Polygon'?[b.coordinates]:b.coordinates;let points=0;check(polys.length>0&&polys.length<=64,'边界面数量无效');for(const poly of polys){check(Array.isArray(poly)&&poly.length>0,'边界环为空');for(const ring of poly){check(Array.isArray(ring)&&ring.length>=4,'边界环过短');for(const pt of ring){points++;check(Array.isArray(pt)&&pt.length===2&&pt.every(Number.isFinite)&&Math.abs(pt[0])<=180&&Math.abs(pt[1])<=80,'边界坐标无效');}check(canonical(ring[0])===canonical(ring.at(-1)),'边界环未闭合');}}check(points<=10000,'边界过大');}
