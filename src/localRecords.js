// A single FIFO queue for explicit and background saves. Each task reads latest committed state.
function createRecordWriter({getData,preparePhotos,write,onCommit,removePhotoFiles,unusedPhotoPaths}) {
  let tail=Promise.resolve();
  return (key,record)=>{
    const task=tail.then(async()=>{
      const previous=getData();const earlier=previous[key].find(old=>old.id===record.id);
      let prepared,committed=false,item;
      try {
        const photos=(record.photos||[]).map(p=>{
          const old=earlier?.photos?.find(x=>x.id===p.id&&x.path);
          return !p.path&&old?{...p,path:old.path}:p;
        });
        prepared=await preparePhotos(photos);
        item={...record,photos:prepared.photos};
        const next={...previous,[key]:[item,...previous[key].filter(old=>old.id!==item.id)]};
        await write(next);committed=true;onCommit(next);
        await removePhotoFiles(unusedPhotoPaths(previous,next));
        return item;
      } catch(e) {
        if(committed)return item;
        if(prepared)await removePhotoFiles(prepared.created);
        throw e;
      }
    });
    tail=task.catch(()=>{});
    return task;
  };
}
module.exports={createRecordWriter};
