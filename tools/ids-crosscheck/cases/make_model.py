"""Writes model.ifc: a small IFC4 model (millimetres) whose elements are edge cases for the
cross-check of Bimlint against IDS. Each element's Name says which case it is.

  python -I make_model.py model.ifc
"""

import sys

import ifcopenshell
import ifcopenshell.api as api
import ifcopenshell.guid

f = api.run("project.create_file", version="IFC4")
project = api.run("root.create_entity", f, ifc_class="IfcProject", name="Cross-check cases")
api.run("unit.assign_unit", f, length={"is_metric": True, "raw": "MILLIMETERS"})
site = api.run("root.create_entity", f, ifc_class="IfcSite", name="Site")
building = api.run("root.create_entity", f, ifc_class="IfcBuilding", name="Building")
storey = api.run("root.create_entity", f, ifc_class="IfcBuildingStorey", name="EG")
api.run("aggregate.assign_object", f, relating_object=project, products=[site])
api.run("aggregate.assign_object", f, relating_object=site, products=[building])
api.run("aggregate.assign_object", f, relating_object=building, products=[storey])
space = api.run("root.create_entity", f, ifc_class="IfcSpace", name="0.01")
api.run("aggregate.assign_object", f, relating_object=storey, products=[space])

n = 0


def gid():
    global n
    n += 1
    return ifcopenshell.guid.compress(f"{n:032x}")


def element(cls, name, container=storey, **attrs):
    e = api.run("root.create_entity", f, ifc_class=cls, name=name, **attrs)
    e.GlobalId = gid()
    if container is not None:
        api.run("spatial.assign_container", f, relating_structure=container, products=[e])
    return e


def pset(e, name, props):
    p = api.run("pset.add_pset", f, product=e, name=name)
    api.run("pset.edit_pset", f, pset=p, properties=props)
    return p


def raw_prop(e, pset_name, prop):
    """A property set written by hand, for values the API would not write (null, empty text)."""
    ps = f.create_entity("IfcPropertySet", ifcopenshell.guid.new(), None, pset_name, None, [prop])
    f.create_entity("IfcRelDefinesByProperties", ifcopenshell.guid.new(), None, None, None, [e], ps)


# Values of a property
w = element("IfcWall", "prop-true")
pset(w, "Pset_WallCommon", {"LoadBearing": True, "IsExternal": True, "Reference": "AW-1"})
w = element("IfcWall", "prop-false")
pset(w, "Pset_WallCommon", {"LoadBearing": False, "IsExternal": False, "Reference": "IW-1"})
w = element("IfcWall", "prop-empty-text")
raw_prop(w, "Pset_WallCommon", f.create_entity("IfcPropertySingleValue", "Reference", None, f.createIfcIdentifier(""), None))
w = element("IfcWall", "prop-blank-text")
raw_prop(w, "Pset_WallCommon", f.create_entity("IfcPropertySingleValue", "Reference", None, f.createIfcIdentifier("  "), None))
w = element("IfcWall", "prop-null")
raw_prop(w, "Pset_WallCommon", f.create_entity("IfcPropertySingleValue", "Reference", None, None, None))
w = element("IfcWall", "prop-absent")
w = element("IfcWall", "prop-text-type")
raw_prop(w, "Pset_WallCommon", f.create_entity("IfcPropertySingleValue", "Reference", None, f.createIfcText("AW-2"), None))

# Inheritance from the type: the instance replaces the type's value
wt = api.run("root.create_entity", f, ifc_class="IfcWallType", name="WT")
pset(wt, "Pset_WallCommon", {"FireRating": "REI30", "Reference": "TYPE"})
for name, own in [("type-only", None), ("type-overridden", "REI90")]:
    w = element("IfcWall", name)
    api.run("type.assign_type", f, related_objects=[w], relating_type=wt)
    if own:
        pset(w, "Pset_WallCommon", {"FireRating": own})

# Lengths in millimetres: the IDS and the rule are in metres
for name, width in [("door-800", 800.0), ("door-799", 799.0), ("door-no-width", None)]:
    d = element("IfcDoor", name, predefined_type="DOOR")
    if width is not None:
        d.OverallWidth = width
        raw_prop(d, "Pset_DoorCommon_X", f.create_entity("IfcPropertySingleValue", "ClearWidth", None, f.createIfcPositiveLengthMeasure(width), None))

# Enumerated value
d = element("IfcDoor", "door-enum", predefined_type="DOOR")
enum = f.create_entity("IfcPropertyEnumeration", "Handing", [f.createIfcLabel("L"), f.createIfcLabel("R")], None)
raw_prop(d, "Pset_X", f.create_entity("IfcPropertyEnumeratedValue", "Handing", None, [f.createIfcLabel("L")], enum))

# Attributes
element("IfcColumn", "")
element("IfcColumn", None)
c = element("IfcColumn", "col-user", predefined_type="USERDEFINED")
c.ObjectType = "Pendelstütze"

# Containment through other relations
asm = element("IfcElementAssembly", "assembly")
part = element("IfcBeam", "beam-in-assembly", container=None)
api.run("aggregate.assign_object", f, relating_object=asm, products=[part])
element("IfcBeam", "beam-in-space", container=space)
element("IfcBeam", "beam-nowhere", container=None)

# Classifications
din = api.run("classification.add_classification", f, classification="DIN 276")
for name, code in [("class-331", "331"), ("class-bad", "A1"), ("class-none", None)]:
    s = element("IfcSlab", name)
    if code:
        api.run("classification.add_reference", f, products=[s], identification=code, name=code, classification=din)
s = element("IfcSlab", "class-nested")
parent = f.create_entity("IfcClassificationReference", None, "330", "330", din)
child = f.create_entity("IfcClassificationReference", None, "331", "331", parent)
f.create_entity("IfcRelAssociatesClassification", ifcopenshell.guid.new(), None, None, None, [s], child)

# Materials
for name, mat in [("mat-beton", "Beton C30/37"), ("mat-none", None)]:
    s = element("IfcCovering", name)
    if mat:
        m = api.run("material.add_material", f, name=mat)
        api.run("material.assign_material", f, products=[s], material=m)
s = element("IfcCovering", "mat-layers")
ls = api.run("material.add_material_set", f, name="Aufbau", set_type="IfcMaterialLayerSet")
for mname in ["Estrich", "Dämmung"]:
    layer = api.run("material.add_layer", f, layer_set=ls, material=api.run("material.add_material", f, name=mname))
    layer.LayerThickness = 50.0
api.run("material.assign_material", f, products=[s], type="IfcMaterialLayerSet", material=ls)

# A proxy, for a prohibited requirement
element("IfcBuildingElementProxy", "proxy")

f.write(sys.argv[1])
