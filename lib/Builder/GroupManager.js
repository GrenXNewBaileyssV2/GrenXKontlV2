export class GroupManager {
    constructor(sock, groupJid) {
        this.sock = sock;
        this.groupJid = groupJid;
    }

    async kick(targetJid) {
        return await this.sock.groupParticipantsUpdate(this.groupJid, [targetJid], 'remove');
    }

    async add(targetJid) {
        return await this.sock.groupParticipantsUpdate(this.groupJid, [targetJid], 'add');
    }

    async promote(targetJid) {
        return await this.sock.groupParticipantsUpdate(this.groupJid, [targetJid], 'promote');
    }

    async demote(targetJid) {
        return await this.sock.groupParticipantsUpdate(this.groupJid, [targetJid], 'demote');
    }

    async setName(newName) {
        return await this.sock.groupUpdateSubject(this.groupJid, newName);
    }

    async setDesc(newDesc) {
        return await this.sock.groupUpdateDescription(this.groupJid, newDesc);
    }

    async setAdminOnly(isAdminOnly) {
        return await this.sock.groupSettingUpdate(this.groupJid, isAdminOnly ? 'announcement' : 'not_announcement');
    }

    async getLink() {
        const code = await this.sock.groupInviteCode(this.groupJid);
        return 'https://chat.whatsapp.com/' + code;
    }

    async getMetadata() {
        return await this.sock.groupMetadata(this.groupJid);
    }
}
