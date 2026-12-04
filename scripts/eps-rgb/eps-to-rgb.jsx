// Illustrator: every EPS in a folder that is in CMYK is saved again in RGB
// (EPS 10, as microstocks ask) into <folder>/rgb/, same file name. Its JPG
// preview, when that is CMYK too (Safari can't read those), is exported again
// from the RGB artwork at the same width, into rgb/ as well. RGB files are
// left alone; the originals are never changed. Run by eps-to-rgb.sh, which
// passes the folder (arguments[0]) and the CMYK JPGs to redo (arguments[1]:
// one "base<TAB>jpg name<TAB>width" per line).
(function (path, jpgList) {
  var folder = new Folder(path);
  if (!folder.exists) return "Folder not found: " + path;
  var out = new Folder(folder.fsName + "/rgb");
  var redo = {};
  var lines = (jpgList || "").split("\n");
  for (var l = 0; l < lines.length; l++) {
    var parts = lines[l].split("\t");
    if (parts.length === 3) redo[parts[0].toLowerCase()] = { name: parts[1], width: Number(parts[2]) };
  }
  var files = folder.getFiles(function (f) { return f instanceof File && /\.eps$/i.test(f.name); });
  var level = app.userInteractionLevel;
  app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
  var converted = [], jpgs = [], rgb = [], failed = [];
  for (var i = 0; i < files.length; i++) {
    var doc = null;
    var base = decodeURI(files[i].name).replace(/\.eps$/i, "");
    var jpg = redo[base.toLowerCase()];
    try {
      doc = app.open(files[i]);
      var cmyk = doc.documentColorSpace === DocumentColorSpace.CMYK;
      if (!cmyk && !jpg) {
        rgb.push(files[i].name);
        continue;
      }
      if (!out.exists) out.create();
      if (cmyk) {
        // File > Document Color Mode > RGB Color
        app.executeMenuCommand("doc-color-rgb");
        var opts = new EPSSaveOptions();
        opts.compatibility = Compatibility.ILLUSTRATOR10;
        opts.embedAllFonts = true;
        opts.cmykPostScript = false;
        opts.preview = EPSPreview.COLORTIFF;
        doc.saveAs(new File(out.fsName + "/" + files[i].name), opts);
        converted.push(files[i].name);
      }
      if (jpg) {
        // the same width as the JPG it replaces (Illustrator scales up to 776 %)
        var rect = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect;
        var scale = Math.min(776, (jpg.width / (rect[2] - rect[0])) * 100);
        var ex = new ExportOptionsJPEG();
        ex.artBoardClipping = true;
        ex.antiAliasing = true;
        ex.qualitySetting = 90;
        ex.horizontalScale = scale;
        ex.verticalScale = scale;
        doc.exportFile(new File(out.fsName + "/" + jpg.name), ExportType.JPEG, ex);
        jpgs.push(jpg.name + (scale >= 776 ? " (smaller: Illustrator's 776 % limit)" : ""));
      }
    } catch (e) {
      failed.push(files[i].name + " (" + e.message + ")");
    } finally {
      if (doc) doc.close(SaveOptions.DONOTSAVECHANGES);
    }
  }
  app.userInteractionLevel = level;
  return files.length + " EPS checked\n" +
    converted.length + " CMYK EPS saved as RGB in " + out.fsName + "\n" +
    jpgs.length + " CMYK JPG exported again as RGB" + (jpgs.length ? ":\n  " + jpgs.join("\n  ") : "") + "\n" +
    rgb.length + " already RGB, left alone\n" +
    (failed.length ? failed.length + " failed:\n  " + failed.join("\n  ") : "0 failed");
})(arguments[0], arguments[1]);
