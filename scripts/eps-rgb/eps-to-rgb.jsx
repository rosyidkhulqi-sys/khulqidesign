// Illustrator: every EPS in a folder that is in CMYK is saved again in RGB
// (EPS 10, as microstocks ask) into <folder>/rgb/, same file name. RGB files
// are left alone; the originals are never changed. Run by eps-to-rgb.sh,
// which passes the folder as arguments[0].
(function (path) {
  var folder = new Folder(path);
  if (!folder.exists) return "Folder not found: " + path;
  var out = new Folder(folder.fsName + "/rgb");
  var files = folder.getFiles(function (f) { return f instanceof File && /\.eps$/i.test(f.name); });
  var level = app.userInteractionLevel;
  app.userInteractionLevel = UserInteractionLevel.DONTDISPLAYALERTS;
  var converted = [], rgb = [], failed = [];
  for (var i = 0; i < files.length; i++) {
    var doc = null;
    try {
      doc = app.open(files[i]);
      if (doc.documentColorSpace !== DocumentColorSpace.CMYK) {
        rgb.push(files[i].name);
        continue;
      }
      // File > Document Color Mode > RGB Color
      app.executeMenuCommand("doc-color-rgb");
      if (!out.exists) out.create();
      var opts = new EPSSaveOptions();
      opts.compatibility = Compatibility.ILLUSTRATOR10;
      opts.embedAllFonts = true;
      opts.cmykPostScript = false;
      opts.preview = EPSPreview.COLORTIFF;
      doc.saveAs(new File(out.fsName + "/" + files[i].name), opts);
      converted.push(files[i].name);
    } catch (e) {
      failed.push(files[i].name + " (" + e.message + ")");
    } finally {
      if (doc) doc.close(SaveOptions.DONOTSAVECHANGES);
    }
  }
  app.userInteractionLevel = level;
  return files.length + " EPS checked\n" +
    converted.length + " CMYK saved as RGB in " + out.fsName + "\n" +
    rgb.length + " already RGB, left alone\n" +
    (failed.length ? failed.length + " failed:\n  " + failed.join("\n  ") : "0 failed");
})(arguments[0]);
