import bpy,sys,os
SRC='parts/nat/glTF/'; OUT='treeout/'
def process(name,out,bark_tris,leaf_tris,HI=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC+name+'.gltf')
    obj=[o for o in bpy.context.scene.objects if o.type=='MESH'][0]
    # base colour images from the original materials
    imgs={}
    for s in obj.material_slots:
        m=s.material
        for n in m.node_tree.nodes:
            if n.type=='TEX_IMAGE' and n.image and not n.image.name.replace('.png','').endswith('_Normal'):
                imgs.setdefault(m.name,n.image)
    print(name,'imgs',{k:v.name for k,v in imgs.items()})
    # split by material
    bpy.context.view_layer.objects.active=obj; obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
    parts=[o for o in bpy.context.scene.objects if o.type=='MESH']; parts_new=[]
    for o in parts:
        mname=o.material_slots[0].material.name; tris=sum(len(p.vertices)-2 for p in o.data.polygons)
        want=leaf_tris if 'Leaves' in mname else bark_tris
        ratio=min(1.0,want/tris)
        bpy.context.view_layer.objects.active=o
        if 'Bark' in mname and not HI:
            # the original trunk + branches are far too detailed: replace them by a plain tapered 8-sided trunk (about 16 triangles)
            vs=[v.co for v in o.data.vertices]; zmax=max(v.z for v in vs); low=[v for v in vs if v.z<0.4]
            r0=max(max(abs(v.x) for v in low),max(abs(v.y) for v in low)) if low else 0.25
            h=zmax*0.62; bpy.data.objects.remove(o,do_unlink=True)
            bpy.ops.mesh.primitive_cone_add(vertices=8,radius1=max(0.1,r0*0.5),radius2=max(0.06,r0*0.22),depth=h,location=(0,0,h/2),end_fill_type='NOTHING')
            o=bpy.context.active_object; o.name='trunk'
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.cube_project(cube_size=1.0); bpy.ops.object.mode_set(mode='OBJECT')
            o.data.materials.append(bpy.data.materials[mname]) if len(o.data.materials)==0 else None
            parts[parts.index([p for p in parts if p.name.startswith(name) or True][0])] if False else None
            t2=sum(len(p.vertices)-2 for p in o.data.polygons); parts_new.append(o)
        elif 'Bark' in mname:
            md=o.modifiers.new('d','DECIMATE'); md.ratio=min(0.5,1100.0/tris)
            bpy.ops.object.modifier_apply(modifier='d'); t2=sum(len(p.vertices)-2 for p in o.data.polygons); parts_new.append(o)
        else:
            # leaves are separate cards: keep a fixed number of whole cards and make each bigger (fuller crown for few triangles)
            import bmesh,random
            bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
            seen=set(); comps=[]
            for v in bm.verts:
                if v.index in seen: continue
                stack=[v]; comp=[]; seen.add(v.index)
                while stack:
                    a=stack.pop(); comp.append(a)
                    for e in a.link_edges:
                        b=e.other_vert(a)
                        if b.index not in seen: seen.add(b.index); stack.append(b)
                comps.append(comp)
            ctris=sum(len(f.verts)-2 for f in bm.faces)/max(1,len(comps))
            keep=max(8,int(want/ctris)); random.seed(7); random.shuffle(comps)
            kept=comps[:keep]; drop=comps[keep:]
            f=min(2.6,(len(comps)/keep)**0.5*0.85)
            for comp in kept:
                c=sum((v.co for v in comp),type(comp[0].co)((0,0,0)))/len(comp)
                for v in comp: v.co=c+(v.co-c)*f
            bmesh.ops.delete(bm,geom=[v for comp in drop for v in comp],context='VERTS')
            bm.to_mesh(o.data); bm.free()
            print('   cards',len(comps),'-> kept',keep,'scale',round(f,2))
            t2=sum(len(p.vertices)-2 for p in o.data.polygons); parts_new.append(o)
        img=imgs[mname]; size=256 if 'Leaves' in mname else 128
        img=img.copy(); img.scale(size,size); img.pack()
        mat=bpy.data.materials.new(mname+'_lite'); mat.use_nodes=True
        nt=mat.node_tree; bsdf=nt.nodes['Principled BSDF']; tex=nt.nodes.new('ShaderNodeTexImage'); tex.image=img
        nt.links.new(tex.outputs['Color'],bsdf.inputs['Base Color'])
        if 'Leaves' in mname:
            nt.links.new(tex.outputs['Alpha'],bsdf.inputs['Alpha']); mat.blend_method='CLIP' if hasattr(mat,'blend_method') else None
            mat.use_backface_culling=False
        bsdf.inputs['Roughness'].default_value=1.0
        o.data.materials.clear(); o.data.materials.append(mat)
        print(' ',mname,tris,'->',t2)
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts_new: o.select_set(True)
    bpy.context.view_layer.objects.active=parts_new[0]
    bpy.ops.export_scene.gltf(filepath=OUT+out+'.glb',export_format='GLB',use_selection=True,export_image_format='JPEG' if False else 'AUTO',export_apply=True,export_materials='EXPORT',export_yup=True)
    print(out,os.path.getsize(OUT+out+'.glb')//1024,'KB')
SOURCES=[('CommonTree_1','a'),('CommonTree_2','b'),('CommonTree_3','c'),('CommonTree_4','d'),('CommonTree_5','e'),('TwistedTree_1','f'),('TwistedTree_2','g'),('TwistedTree_3','h')]
import sys
for src,k in SOURCES:
    process(src,'tl_'+k,110,190,False)
    process(src,'th_'+k,110,100000,True)
