# Nested folders and videos for the local preview: python3 tests/folders_demo.py <app.sqlite>
import sqlite3,sys
d=sqlite3.connect(sys.argv[1]); g=d.execute("select id from galleries").fetchone()[0]; ids=[r[0] for r in d.execute("select id from media order by id")]
F=['Haldi / Video','Clips','Wedding photos','Wedding photos / Matkor','Wedding photos / Tilak / Family','Tilak video','Tilak video / Baraat','Ravi Karuwa','Engagement photos','Reception / Project / Footage']
d.execute("delete from folders")
for i,f in zip(ids,F): d.execute("update media set folder=? where id=?",(f,i)); d.execute("insert into folders(gallery_id,name,created_at) values(?,?,1)",(g,f))
d.execute("update media set is_video=1 where id in(?,?,?)",(ids[0],ids[1],ids[5])); d.commit()
