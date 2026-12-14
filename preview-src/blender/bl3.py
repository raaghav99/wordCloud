import bpy,os
for name,out in [('Grass_Common_Short','gr_short'),('Grass_Common_Tall','gr_tall')]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'parts/nat/glTF/{name}.gltf')
    for o in bpy.context.scene.objects:
        if o.type=='MESH':
            tris=sum(len(p.vertices)-2 for p in o.data.polygons); print(name,'tris',tris,'dim',tuple(round(x,2) for x in o.dimensions),'mats',[s.material.name for s in o.material_slots])
            for s in o.material_slots:
                for n in s.material.node_tree.nodes:
                    if n.type=='TEX_IMAGE' and n.image: n.image.scale(128,128); n.image.pack(); print(' img',n.image.name,n.image.size[:])
    bpy.ops.export_scene.gltf(filepath='treeout/'+out+'.glb',export_format='GLB',export_apply=True)
    print(out,os.path.getsize('treeout/'+out+'.glb')//1024,'KB')
