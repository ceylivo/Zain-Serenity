import "server-only";
export type PlatformRole="owner"|"maintainer";
export function getPlatformRole(user:{role?:string;platformRole?:string}|null|undefined):PlatformRole|null{if(!user)return null;if(user.role==="admin")return "owner";return user.platformRole==="owner"||user.platformRole==="maintainer"?user.platformRole:null;}
export function canManagePlatform(user:{role?:string;platformRole?:string}|null|undefined):boolean{return getPlatformRole(user)==="owner";}