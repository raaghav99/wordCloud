import bpy,os,sys
SRC='utree/'; OUT='treeout/'
def process(name,out,tris_target,size):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC+name+'.glb')
    obj=[o for o in bpy.context.scene.objects if o.type=='MESH'][0]
    img=None
    for s in obj.material_slots:
        for n in s.material.node_tree.nodes:
            if n.type=='TEX_IMAGE' and n.image:
                # the base colour is the image wired to 'Base Color'
                for l in n.outputs['Color'].links:
                    if l.to_socket.name=='Base Color': img=n.image
    if img is None: raise SystemExit('no base colour image in '+name)
    tris=sum(len(p.vertices)-2 for p in obj.data.polygons)
    bpy.context.view_layer.objects.active=obj; obj.select_set(True)
    md=obj.modifiers.new('d','DECIMATE'); md.ratio=min(1.0,tris_target/tris)
    bpy.ops.object.modifier_apply(modifier='d')
    t2=sum(len(p.vertices)-2 for p in obj.data.polygons)
    img=img.copy(); img.scale(size,size); img.file_format='JPEG'; img.pack()
    mat=bpy.data.materials.new('lite'); mat.use_nodes=True; nt=mat.node_tree; b=nt.nodes['Principled BSDF']; t=nt.nodes.new('ShaderNodeTexImage'); t.image=img
    nt.links.new(t.outputs['Color'],b.inputs['Base Color']); b.inputs['Roughness'].default_value=1.0; b.inputs['Metallic'].default_value=0.0; mat.use_backface_culling=False
    obj.data.materials.clear(); obj.data.materials.append(mat)
    bpy.ops.export_scene.gltf(filepath=OUT+out+'.glb',export_format='GLB',use_selection=True,export_image_format='JPEG',export_image_quality=82,export_apply=True)
    print(name,out,tris,'->',t2,os.path.getsize(OUT+out+'.glb')//1024,'KB')
for src,k in [('oak-tree','i'),('apple-tree','j'),('cherry-blossom-tree','k'),('palm-tree','l')]:
    process(src,'tl_'+k,320,256)
    process(src,'th_'+k,2600,512)
